const fs = require('fs');
const path = require('path');
const { createWriteStream } = require('fs');
const { pipeline } = require('stream');
const { promisify } = require('util');
const { execSync } = require('child_process');
const { loadExtensionsConfig } = require('./extensions-config');

class Packager {
  constructor(logger) {
    this.logger = logger;
    this.prefixes = ['com_', 'mod_', 'plg_', 'tpl_', 'pkg_', 'lib_'];
  }

  /**
   * Obtiene la versión desde múltiples fuentes en orden de precedencia:
   * 1. Git tag (ej: v1.2.3 → 1.2.3)
   * 2. Variable de entorno VERSION (desde .env del proyecto o joomla-sync-tools)
   * 3. null si no existe
   * @param {string} projectPath - Ruta del proyecto para cargar su .env
   * @returns {string|null} Versión o null
   */
  resolveVersion(projectPath = process.cwd()) {
    const config = loadExtensionsConfig(projectPath);
    if (config?.config?.version) {
      this.logger.debug(`Versión desde extensions-config.json: ${config.config.version}`);
      return config.config.version;
    }

    // Cargar .env del proyecto (si existe)
    const projectEnvPath = path.join(projectPath, '.env');
    if (fs.existsSync(projectEnvPath)) {
      const dotenv = require('dotenv');
      const projectEnv = dotenv.parse(fs.readFileSync(projectEnvPath, 'utf8'));
      if (projectEnv.VERSION) {
        this.logger.debug(`Versión desde .env del proyecto: ${projectEnv.VERSION}`);
        return projectEnv.VERSION;
      }
    }

    // 1. Intentar obtener del git tag
    try {
      const gitTag = execSync('git describe --tags --exact-match HEAD 2>/dev/null || echo ""', {
        cwd: projectPath,
        encoding: 'utf8'
      }).trim();
      
      if (gitTag && gitTag.startsWith('v')) {
        this.logger.debug(`Versión desde git tag: ${gitTag}`);
        return gitTag.substring(1);
      } else if (gitTag) {
        this.logger.debug(`Versión desde git tag: ${gitTag}`);
        return gitTag;
      }
    } catch (err) {
      // No es un tag, continuamos
    }

    // 2. Usar variable de entorno VERSION (fallback a joomla-sync-tools/.env)
    if (process.env.VERSION) {
      this.logger.debug(`Versión desde variable de entorno: ${process.env.VERSION}`);
      return process.env.VERSION;
    }

    return null;
  }

  /**
   * Obtiene la fecha actual en formato YYYY-MM-DD
   * @returns {string} Fecha formateada
   */
  getCurrentDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Reemplaza wildcards en el contenido del manifest XML
   * @param {string} xmlContent - Contenido del XML
   * @param {string|null} version - Versión a usar o null
   * @returns {Object} {updated: string, replacements: {date: bool, version: bool}, errors: string[]}
   */
  replaceManifestWildcards(xmlContent, version = null) {
    const errors = [];
    const replacements = { date: false, version: false };
    let updated = xmlContent;

    // 1. Reemplazar {date} en <creationDate>
    const datePattern = /<creationDate>([^<]*)<\/creationDate>/;
    const dateMatch = updated.match(datePattern);
    
    if (dateMatch) {
      const currentValue = dateMatch[1];
      // Si está vacío o contiene {date}, reemplazar con fecha actual
      if (!currentValue || currentValue.includes('{date}')) {
        const newDate = this.getCurrentDate();
        updated = updated.replace(datePattern, `<creationDate>${newDate}</creationDate>`);
        replacements.date = true;
        this.logger.debug(`  - creationDate: "${currentValue}" → "${newDate}"`);
      }
    }

    // 2. Reemplazar {version} en <version>
    const versionPattern = /<version>([^<]*)<\/version>/;
    const versionMatch = updated.match(versionPattern);
    
    if (versionMatch) {
      const currentValue = versionMatch[1];
      
      // Si contiene {version} o está vacío, necesitamos una versión
      if (currentValue.includes('{version}') || currentValue === '') {
        if (!version) {
          errors.push(
            `Manifest tiene wildcard {version} o está vacío, pero no hay versión disponible. ` +
            `Especifique: 1) git tag (ej: v1.0.0), 2) variable VERSION en .env`
          );
        } else {
          updated = updated.replace(versionPattern, `<version>${version}</version>`);
          replacements.version = true;
          this.logger.debug(`  - version: "${currentValue}" → "${version}"`);
        }
      } else {
        // Mantener valor existente
        this.logger.debug(`  - version: "${currentValue}" (sin cambios)`);
      }
    }

    return { updated, replacements, errors };
  }

  /**
   * Lee el manifest XML de una extensión y actualiza wildcards EN MEMORIA
   * NO modifica el archivo en disco - solo retorna el contenido actualizado
   * @param {string} manifestPath - Ruta del manifest
   * @param {string|null} version - Versión a usar
   * @returns {Object} {updated: boolean, content: string, errors: string[]}
   */
  updateManifestWildcards(manifestPath, version = null) {
    const errors = [];

    if (!fs.existsSync(manifestPath)) {
      errors.push(`Manifest no encontrado: ${manifestPath}`);
      return { updated: false, content: '', errors };
    }

    try {
      const content = fs.readFileSync(manifestPath, 'utf8');
      const { updated, replacements, errors: replaceErrors } = this.replaceManifestWildcards(content, version);
      
      if (replaceErrors.length > 0) {
        return { updated: false, content, errors: replaceErrors };
      }

      // Retornar el contenido actualizado sin modificar el disco
      // El contenido actualizado se usará para incluir en el ZIP durante el empaquetado
      if (replacements.date || replacements.version) {
        this.logger.debug(`  ✓ Manifest procesado (wildcard reemplazados en memoria)`);
        return { updated: true, content: updated, errors: [] };
      }

      return { updated: false, content, errors: [] };
    } catch (err) {
      errors.push(`Error leyendo manifest: ${err.message}`);
      return { updated: false, content: '', errors };
    }
  }

  /**
   * Extrae el nombre limpio de la extensión sin prefijo
   * @param {string} name - Nombre con posible prefijo
   * @returns {string} Nombre sin prefijo
   */
  stripPrefix(name) {
    // Remover prefijos conocidos
    for (const prefix of this.prefixes) {
      if (name.startsWith(prefix)) {
        return name.substring(prefix.length);
      }
    }
    // También remover plg_<group>_ patterns
    const pluginMatch = name.match(/^plg_[a-z]+_(.+)$/);
    if (pluginMatch) {
      return pluginMatch[1];
    }
    return name;
  }

  /**
   * Detecta el tipo de extensión basado en el directorio fuente
   * @param {string} sourceDir - Directorio fuente
   * @param {string} basePath - Ruta base del proyecto
   * @returns {Object} {type, prefix, folder, context}
   */
  detectExtensionType(sourceDir, basePath) {
    const relPath = path.relative(basePath, sourceDir);
    const pathParts = relPath.split(path.sep).filter(p => p);

    // Detectar por estructura de directorio
    if (pathParts[0] === 'components' || relPath.includes('components')) {
      return {
        type: 'component',
        prefix: 'com_',
        folder: 'components',
        context: 'site'
      };
    }

    if (pathParts[0] === 'modules' || relPath.includes('modules')) {
      // Determinar si es site o admin
      const context = relPath.includes('site') ? 'site' : 'admin';
      return {
        type: 'module',
        prefix: 'mod_',
        folder: `modules/${context}`,
        context: context
      };
    }

    if (pathParts[0] === 'plugins' || relPath.includes('plugins')) {
      // plugins/group/plugin
      const pluginGroup = pathParts[1] || 'system';
      return {
        type: 'plugin',
        prefix: `plg_${pluginGroup}_`,
        folder: `plugins/${pluginGroup}`,
        context: 'site',
        group: pluginGroup
      };
    }

    if (pathParts[0] === 'templates' || relPath.includes('templates')) {
      // Determinar si es site o admin
      const context = relPath.includes('admin') ? 'admin' : 'site';
      return {
        type: 'template',
        prefix: 'tpl_',
        folder: `templates/${context}`,
        context: context
      };
    }

    if (pathParts[0] === 'packages' || relPath.includes('packages')) {
      return {
        type: 'package',
        prefix: 'pkg_',
        folder: 'packages',
        context: 'site'
      };
    }

    if (pathParts[0] === 'libraries' || relPath.includes('libraries')) {
      return {
        type: 'library',
        prefix: 'lib_',
        folder: 'libraries',
        context: 'site'
      };
    }

    // Por defecto, asumir que es un componente
    return {
      type: 'unknown',
      prefix: '',
      folder: 'other',
      context: 'site'
    };
  }

  /**
   * Empaqueta una extensión en un archivo ZIP
   * @param {string} sourceDir - Directorio fuente a empaquetar
   * @param {string} outputDir - Directorio donde guardar el ZIP
   * @param {string} packageName - Nombre base del paquete (sin .zip)
   * @param {Object} options - Opciones de empaquetado
   * @returns {Promise<{success: boolean, path: string, size: number, files: number}>}
   */
  async packageExtension(sourceDir, outputDir, packageName, options = {}) {
    const {
      includePatterns = ['**/*'],
      excludePatterns = [
        'node_modules/**',
        'dist/**',
        'build/**',
        '.git/**',
        '.env*',
        '*.log',
        '*.bak',
        '.gitignore',
        '.DS_Store',
        'changelog.md',
        'release-config.json'
      ],
      version = null,
      removeSourceDir = false,
      basePath = process.cwd(),
      organizeByType = true,
      resolveVersion = false  // Si true, intenta resolver la versión automáticamente
    } = options;

    // Validaciones
    if (!fs.existsSync(sourceDir)) {
      this.logger.error(`Directorio fuente no encontrado: ${sourceDir}`);
      return { success: false, error: 'SOURCE_NOT_FOUND' };
    }

    // Detectar tipo de extensión
    const extensionInfo = this.detectExtensionType(sourceDir, basePath);

    // Buscar y procesar manifest con wildcards
    const manifestPath = this.findManifestFile(sourceDir);
    let resolvedVersion = version;
    let manifestResult = null;

    // Si la versión es un wildcard {version}, tratarla como null para resolver
    if (resolvedVersion === '{version}') {
      resolvedVersion = null;
    }

    if (manifestPath) {
      this.logger.debug(`Procesando manifest: ${path.basename(manifestPath)}`);
      
      // Si no hay versión explícita, intentar resolver
      if (!resolvedVersion && resolveVersion) {
        resolvedVersion = this.resolveVersion(basePath);
      }

      // Actualizar wildcards en el manifest
      manifestResult = this.updateManifestWildcards(manifestPath, resolvedVersion);
      
      if (manifestResult.errors.length > 0) {
        manifestResult.errors.forEach(err => {
          this.logger.error(`  ✗ ${err}`);
        });
        // Si hay error crítico sobre versión, abortar empaquetado
        if (manifestResult.errors.some(e => e.includes('versión'))) {
          return { 
            success: false, 
            error: 'MANIFEST_VALIDATION_ERROR',
            details: manifestResult.errors.join('; ')
          };
        }
      }

      // Extraer versión del manifest actualizado para nombrar el ZIP
      if (!resolvedVersion) {
        const versionMatch = manifestResult.content.match(/<version>([^<]+)<\/version>/);
        if (versionMatch) {
          resolvedVersion = versionMatch[1];
        }
      }
    }

    let finalOutputDir = outputDir;

    if (organizeByType) {
      finalOutputDir = path.join(outputDir, extensionInfo.folder);
      if (!fs.existsSync(finalOutputDir)) {
        try {
          fs.mkdirSync(finalOutputDir, { recursive: true });
        } catch (err) {
          this.logger.error(`No se pudo crear directorio: ${finalOutputDir}`);
          return { success: false, error: 'OUTPUT_DIR_CREATE_FAILED' };
        }
      }
    }

    if (!fs.existsSync(finalOutputDir)) {
      try {
        fs.mkdirSync(finalOutputDir, { recursive: true });
      } catch (err) {
        this.logger.error(`No se pudo crear directorio de salida: ${finalOutputDir}`);
        return { success: false, error: 'OUTPUT_DIR_CREATE_FAILED' };
      }
    }

    try {
      // Importar archiver dinámicamente o usar alternativa nativa
      let archiver;
      try {
        archiver = require('archiver');
      } catch (e) {
        this.logger.warn('Archiver no está instalado, usando método nativo');
        return this.packageExtensionNative(sourceDir, finalOutputDir, packageName, {
          ...options,
          version: resolvedVersion,  // Pasar la versión resuelta
          updatedFiles: (manifestPath && manifestResult && manifestResult.updated) 
            ? { [path.basename(manifestPath)]: manifestResult.content }
            : {}
        }, extensionInfo);
      }

      // Nombre con prefijo
      const prefixedName = extensionInfo.prefix ? `${extensionInfo.prefix}${packageName}` : packageName;
      const fileName = resolvedVersion ? `${prefixedName}.v${resolvedVersion}.zip` : `${prefixedName}.zip`;
      const outputPath = path.join(finalOutputDir, fileName);

      // Preparar archivos actualizados: si el manifest fue actualizado, usarlo en memoria
      const updatedFiles = {};
      if (manifestPath && manifestResult && manifestResult.updated) {
        // Usar nombre relativo del manifest en el ZIP
        const manifestFileName = path.basename(manifestPath);
        updatedFiles[manifestFileName] = manifestResult.content;
      }

      return new Promise((resolve) => {
        const output = createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        let fileCount = 0;

        // Trackers
        archive.on('entry', () => {
          fileCount++;
        });

        output.on('close', () => {
          const stats = fs.statSync(outputPath);
          this.logger.success(
            `Paquete creado: ${fileName} (${fileCount} archivos, ${this.formatBytes(stats.size)})`
          );
          resolve({
            success: true,
            path: outputPath,
            size: stats.size,
            files: fileCount
          });
        });

        archive.on('error', (err) => {
          this.logger.error(`Error al crear paquete: ${err.message}`);
          resolve({ success: false, error: 'ARCHIVE_ERROR', details: err.message });
        });

        output.on('error', (err) => {
          this.logger.error(`Error al escribir paquete: ${err.message}`);
          resolve({ success: false, error: 'WRITE_ERROR', details: err.message });
        });

        archive.pipe(output);

        // Agregar archivos
        const sourceBaseName = path.basename(sourceDir);
        
        // Leer recursivamente los archivos, usando updatedFiles para contenido en memoria
        this.addFilesToArchive(archive, sourceDir, sourceBaseName, excludePatterns, updatedFiles);

        archive.finalize();
      });
    } catch (err) {
      this.logger.error(`Error inesperado al empaquetar: ${err.message}`);
      return { success: false, error: 'UNEXPECTED_ERROR', details: err.message };
    }
  }

  /**
   * Implementación nativa usando ZIP sin dependencias externas
   */
  async packageExtensionNative(sourceDir, outputDir, packageName, options = {}, extensionInfo = {}) {
    const { version = null, excludePatterns = [], updatedFiles = {} } = options;
    const { prefix = '' } = extensionInfo;
    
    const prefixedName = prefix ? `${prefix}${packageName}` : packageName;
    const fileName = version ? `${prefixedName}.v${version}.zip` : `${prefixedName}.zip`;
    const outputPath = path.join(outputDir, fileName);

    try {
      // Si hay archivos actualizados, escribirlos temporalmente
      const tempFiles = [];
      if (Object.keys(updatedFiles).length > 0) {
        for (const [filename, content] of Object.entries(updatedFiles)) {
          const filePath = path.join(sourceDir, filename);
          // Hacer backup del archivo original
          if (fs.existsSync(filePath)) {
            const backup = filePath + '.bak.tmp';
            fs.copyFileSync(filePath, backup);
            tempFiles.push({ original: filePath, backup });
          }
          // Escribir contenido actualizado
          fs.writeFileSync(filePath, content, 'utf8');
        }
      }

      const hiddenFiles = this.hideMetadataFilesForNativeZip(sourceDir, excludePatterns);

      try {
        // Usar PowerShell en Windows o zip en Unix
        const isWindows = process.platform === 'win32';
        const { execSync } = require('child_process');

        let fileCount = 0;
        let command = '';

        if (isWindows) {
          // PowerShell: Compress-Archive con exclusión de archivos temporales
          const escapedSource = sourceDir.replace(/'/g, "''");
          const escapedOutput = outputPath.replace(/'/g, "''");
          const excluded = ['*.bak.tmp', ...this.nativeExcludePatterns(excludePatterns)];
          const excludesClause = excluded.map((pattern) => `'${pattern.replace(/'/g, "''")}'`).join(',');
          command = `powershell -Command "Get-ChildItem -Path '${escapedSource}' -Recurse -Exclude ${excludesClause} | Compress-Archive -DestinationPath '${escapedOutput}' -Force"`;
        } else {
          // zip en Unix/Linux/Mac
          const sourceBase = path.basename(sourceDir);
          const sourceParent = path.dirname(sourceDir);
          const excludes = ['*.bak.tmp', ...this.nativeExcludePatterns(excludePatterns)];
          const excludeArgs = excludes.map((pattern) => `-x "${pattern}"`).join(' ');
          command = `cd "${sourceParent}" && zip -r -q "${outputPath}" "${sourceBase}" ${excludeArgs}`;
        }

        execSync(command, { stdio: 'pipe' });

        const stats = fs.statSync(outputPath);
        
        // Contar archivos aproximadamente
        fileCount = this.countFilesRecursive(sourceDir);

        this.logger.success(
          `Paquete creado: ${fileName} (~${fileCount} archivos, ${this.formatBytes(stats.size)})`
        );

        return {
          success: true,
          path: outputPath,
          size: stats.size,
          files: fileCount
        };
      } finally {
        // Restaurar archivos originales
        for (const { original, backup } of tempFiles) {
          if (fs.existsSync(backup)) {
            fs.copyFileSync(backup, original);
            fs.unlinkSync(backup);
          }
        }
        this.restoreHiddenFiles(hiddenFiles);
      }
    } catch (err) {
      this.logger.error(`Error al crear paquete (nativo): ${err.message}`);
      return { success: false, error: 'NATIVE_ZIP_FAILED', details: err.message };
    }
  }


  /**
   * Agrega archivos a un archivo de Archiver recursivamente
   */
  addFilesToArchive(archive, sourceDir, relativePath, excludePatterns = [], updatedFiles = {}) {
    if (!fs.existsSync(sourceDir)) {
      return;
    }

    const entries = fs.readdirSync(sourceDir, { withFileTypes: true });

    entries.forEach(entry => {
      const fullPath = path.join(sourceDir, entry.name);
      const archivePath = path.join(relativePath, entry.name);

      // Verificar exclusiones
      if (this.shouldExclude(archivePath, excludePatterns)) {
        return;
      }

      if (entry.isDirectory()) {
        this.addFilesToArchive(archive, fullPath, archivePath, excludePatterns, updatedFiles);
      } else {
        // Verificar si hay una versión actualizada en memoria
        if (updatedFiles[entry.name]) {
          // Usar contenido en memoria (ej: manifest actualizado)
          archive.append(updatedFiles[entry.name], { name: archivePath });
        } else {
          // Usar archivo del disco
          archive.file(fullPath, { name: archivePath });
        }
      }
    });
  }

  /**
   * Verifica si un archivo debe ser excluido
   */
  shouldExclude(filePath, excludePatterns) {
    const normalizedPath = String(filePath).replaceAll('\\', '/');
    const basename = path.posix.basename(normalizedPath);

    return excludePatterns.some((pattern) => {
      const normalizedPattern = String(pattern).replaceAll('\\', '/');
      if (!normalizedPattern.includes('/') && !normalizedPattern.includes('*') && !normalizedPattern.includes('?')) {
        return basename === normalizedPattern;
      }
      if (normalizedPattern.endsWith('/**')) {
        const prefix = normalizedPattern.slice(0, -3).replace(/\/$/, '');
        return normalizedPath.includes(`/${prefix}/`)
          || normalizedPath.endsWith(`/${prefix}`)
          || normalizedPath === prefix;
      }
      if (!normalizedPattern.includes('/') && (normalizedPattern.includes('*') || normalizedPattern.includes('?'))) {
        return globToRegex(normalizedPattern).test(basename);
      }

      const regex = globToRegex(normalizedPattern);
      const stripped = normalizedPath.split('/').slice(1).join('/');
      return regex.test(normalizedPath) || regex.test(stripped);
    });
  }

  nativeExcludePatterns(excludePatterns) {
    const patterns = [];
    for (const pattern of excludePatterns) {
      const normalized = String(pattern).replaceAll('\\', '/');
      if (!normalized.includes('/')) {
        patterns.push(normalized);
        patterns.push(`*/${normalized}`);
        patterns.push(`**/${normalized}`);
        continue;
      }
      patterns.push(normalized);
      patterns.push(`*/${normalized}`);
      patterns.push(`**/${normalized}`);
    }
    return [...new Set(patterns)];
  }

  hideMetadataFilesForNativeZip(sourceDir, excludePatterns) {
    const hidden = [];
    const protectedNames = new Set(
      excludePatterns
        .filter((pattern) => !pattern.includes('/') && !pattern.includes('*') && !pattern.includes('?'))
    );
    if (!protectedNames.size) {
      return hidden;
    }

    const visit = (dir) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const filePath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          visit(filePath);
          continue;
        }
        if (!protectedNames.has(entry.name)) {
          continue;
        }
        const backupPath = `${filePath}.bak.tmp`;
        fs.copyFileSync(filePath, backupPath);
        fs.unlinkSync(filePath);
        hidden.push({ filePath, backupPath });
      }
    };

    visit(sourceDir);
    return hidden;
  }

  restoreHiddenFiles(hiddenFiles) {
    for (const { filePath, backupPath } of hiddenFiles) {
      if (fs.existsSync(backupPath)) {
        fs.copyFileSync(backupPath, filePath);
        fs.unlinkSync(backupPath);
      }
    }
  }

  /**
   * Cuenta archivos recursivamente
   */
  countFilesRecursive(dir) {
    let count = 0;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      entries.forEach(entry => {
        if (entry.isDirectory()) {
          count += this.countFilesRecursive(path.join(dir, entry.name));
        } else {
          count++;
        }
      });
    } catch (err) {
      // Ignorar errores en conteo
    }
    return count;
  }

  /**
   * Extrae la versión del archivo manifest XML
   */
  extractVersionFromManifest(manifestPath) {
    if (!fs.existsSync(manifestPath)) {
      return null;
    }

    try {
      const content = fs.readFileSync(manifestPath, 'utf8');
      const versionMatch = content.match(/<version[^>]*>([^<]+)<\/version>/i);
      return versionMatch ? versionMatch[1] : null;
    } catch (err) {
      this.logger.debug(`Error al leer versión del manifest: ${err.message}`);
      return null;
    }
  }

  /**
   * Busca el archivo manifest principal en una carpeta
   */
  findManifestFile(extensionDir) {
    const possibleNames = [
      `${path.basename(extensionDir)}.xml`,
      'manifest.xml',
      'package.xml'
    ];

    for (const name of possibleNames) {
      const filePath = path.join(extensionDir, name);
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    }

    // Si no encuentra, buscar cualquier .xml en la raíz
    const files = fs.readdirSync(extensionDir);
    const xmlFile = files.find(f => f.endsWith('.xml'));
    return xmlFile ? path.join(extensionDir, xmlFile) : null;
  }

  /**
   * Empaqueta múltiples extensiones
   */
  async packageMultiple(extensionDirs, outputDir, options = {}) {
    this.logger.section('Empaquetando extensiones múltiples');

    const results = [];
    let successCount = 0;
    let errorCount = 0;
    
    const basePath = options.basePath || process.cwd();

    for (const extensionDir of extensionDirs) {
      if (!fs.existsSync(extensionDir)) {
        this.logger.warn(`Directorio no encontrado: ${extensionDir}`);
        errorCount++;
        continue;
      }

      const extensionName = path.basename(extensionDir);
      
      // Buscar versión en manifest si está habilitado
      let version = options.useManifestVersion ? 
        this.extractVersionFromManifest(this.findManifestFile(extensionDir)) : 
        null;

      // Detectar tipo de extensión
      const extensionInfo = this.detectExtensionType(extensionDir, basePath);
      
      // Extraer nombre limpio (sin prefijo redundante)
      const cleanName = this.stripPrefix(extensionName);
      const displayName = extensionInfo.prefix ? `${extensionInfo.prefix}${cleanName}` : cleanName;

      this.logger.info(`Empaquetando: ${displayName}${version ? ` (v${version})` : ''} [${extensionInfo.type}]`);

      const result = await this.packageExtension(
        extensionDir,
        outputDir,
        cleanName,
        { 
          version,
          excludePatterns: options.excludePatterns,
          includePatterns: options.includePatterns,
          basePath: basePath,
          organizeByType: options.organizeByType !== false,  // true por defecto
          resolveVersion: true  // Permitir resolver versión desde git tag o .env
        }
      );

      if (result.success) {
        successCount++;
      } else {
        errorCount++;
      }

      results.push({ 
        extensionName: cleanName,
        displayName,
        extensionInfo, 
        ...result 
      });
    }

    this.logger.section(`✓ Empaquetado completado: ${successCount} éxito, ${errorCount} errores`);
    return results;
  }


  /**
   * Formato de bytes legible
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }
}

module.exports = Packager;

function globToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '::DOUBLE_STAR::')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/::DOUBLE_STAR::/g, '.*');
  return new RegExp(`(^|.*/)${escaped}$`);
}
