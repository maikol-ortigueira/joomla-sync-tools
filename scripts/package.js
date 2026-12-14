#!/usr/bin/env node

require('dotenv').config({ path: __dirname + '/../.env' });

const path = require('path');
const fs = require('fs');
const Logger = require('../lib/logger');
const ConfigLoader = require('../lib/config-loader');
const Packager = require('../lib/packager');
const ManifestUpdater = require('../lib/manifest-updater');
const { isExtensionSelected } = require('../lib/extensions-config');

class PackageManager {
  constructor() {
    this.logger = new Logger({ level: process.env.LOG_LEVEL || 'info' });
    this.logger.section('JOOMLA EXTENSION PACKAGER v1.0.0');
  }

  async run() {
    try {
      // Cargar configuración
      this.logger.info('Cargando configuración...');
      this.config = new ConfigLoader(process.cwd());

      this.logger.info(`Proyecto: ${this.config.projectConfig.projectName}`);
      this.logger.info(`Joomla Root: ${this.config.projectConfig.joomlaRoot}`);

      // Validar que tenemos una carpeta de salida configurada
      const outputDir = this.getPackageOutputDir();
      if (!outputDir) {
        this.logger.error('PACKAGE_OUTPUT_DIR no configurado en .env del proyecto');
        process.exit(1);
      }

      this.logger.info(`Directorio de salida: ${outputDir}`);

      // Crear empaquetador
      const packager = new Packager(this.logger);

      // Opciones de empaquetado
      const options = {
        useManifestVersion: this.config.projectConfig.packageUseVersion,
        excludePatterns: this.getExcludePatterns(),
        basePath: this.config.projectPath,
        organizeByType: true  // Organizar por tipo de extensión
      };

      // ============================================================
      // FASE 1: Recopilar y empaquetar EXTENSIONES (sin paquetes)
      // ============================================================
      const extensionDirs = this.collectExtensionDirs();
      
      let extensionResults = [];
      if (extensionDirs.length > 0) {
        this.logger.section('FASE 1: Empaquetando Extensiones');
        this.logger.info(`Extensiones encontradas: ${extensionDirs.length}`);
        extensionDirs.forEach(dir => {
          this.logger.debug(`  - ${path.relative(this.config.projectPath, dir)}`);
        });

        // Empaquetar extensiones
        extensionResults = await packager.packageMultiple(extensionDirs, outputDir, options);
      } else {
        this.logger.warn('No se encontraron extensiones para empaquetar');
      }

      // ============================================================
      // FASE 2: Copiar ZIPs de extensiones a la carpeta del package
      // ============================================================
      this.logger.section('FASE 2: Copiando ZIPs al package');
      await this.copyExtensionZipsToPackage(outputDir);

      // ============================================================
      // FASE 3: Preparar ZIPs para Packages (buscar últimas versiones)
      // ============================================================
      const packageDirs = this.collectPackageDirs();
      
      if (packageDirs.length > 0) {
        await this.preparePackageZips(packageDirs, outputDir);
      }

      // ============================================================
      // FASE 4: Recopilar y empaquetar PAQUETES
      // ============================================================
      let packageResults = [];
      if (packageDirs.length > 0) {
        this.logger.section('FASE 4: Empaquetando Packages');
        this.logger.info(`Packages encontrados: ${packageDirs.length}`);
        packageDirs.forEach(dir => {
          this.logger.debug(`  - ${path.relative(this.config.projectPath, dir)}`);
        });

        // Empaquetar packages (que ya tienen los ZIPs de extensiones dentro)
        packageResults = await packager.packageMultiple(packageDirs, outputDir, options);
      } else {
        this.logger.warn('No se encontraron packages para empaquetar');
      }

      // ============================================================
      // FASE 5: Actualizar manifest del package automáticamente
      // ============================================================
      this.logger.section('FASE 5: Actualizando manifests');
      await this.updatePackageManifest(outputDir, extensionResults);

      // ============================================================
      // Resumen final
      // ============================================================
      const allResults = [...extensionResults, ...packageResults];
      this.printSummary(allResults, outputDir);

      const hasErrors = allResults.some(r => !r.success);
      process.exit(hasErrors ? 1 : 0);

    } catch (err) {
      this.logger.error(`Error fatal: ${err.message}`);
      this.logger.debug(err.stack);
      process.exit(1);
    }
  }

  /**
   * Busca archivos ZIP recursivamente en un directorio
   */
  findZipsRecursive(dir) {
    const zips = [];
    
    if (!fs.existsSync(dir)) {
      return zips;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        // Buscar recursivamente en subdirectorios
        zips.push(...this.findZipsRecursive(fullPath));
      } else if (entry.name.endsWith('.zip')) {
        zips.push(fullPath);
      }
    }
    
    return zips;
  }

  /**
   * Copia los ZIPs de las extensiones (componentes, plugins, etc.) a la carpeta del package
   * Esto es necesario para que el package pueda incluir todas las extensiones
   * Busca recursivamente en subcarpetas (ej: plugins/system/, plugins/webservices/)
   */
  async copyExtensionZipsToPackage(outputDir) {
    try {
      const projectConfig = this.config.projectConfig;
      
      // Buscar carpeta del package
      if (!projectConfig.packages.enabled || !projectConfig.packages.srcDir) {
        return;
      }

      const packagesDir = projectConfig.packages.srcDir;
      if (!fs.existsSync(packagesDir)) {
        return;
      }

      const entries = fs.readdirSync(packagesDir);
      if (entries.length === 0) {
        return;
      }

      // Generalmente hay una sola carpeta de package (ej: "mipkg")
      const packageFolder = entries.find(e => {
        const fullPath = path.join(packagesDir, e);
        return fs.statSync(fullPath).isDirectory();
      });

      if (!packageFolder) {
        return;
      }

      const packageDir = path.join(packagesDir, packageFolder);
      
      // Leer el manifest del package para saber qué ZIPs se necesitan
      const manifestUpdater = new ManifestUpdater(this.logger);
      const manifestPath = manifestUpdater.findPackageManifest(packageDir);
      
      let requiredZips = [];
      if (manifestPath) {
        // Usar XML parser para extraer ZIPs (ignora automáticamente comentarios)
        const zipNames = await manifestUpdater.extractZipNamesFromManifest(manifestPath);
        requiredZips = zipNames.map(name => name.replace('.zip', ''));
      }

      let copiedCount = 0;
      
      // Tipos de extensiones a procesar
      const extensionTypes = ['components', 'plugins', 'modules', 'templates', 'libraries'];
      
      for (const type of extensionTypes) {
        const typeDir = path.join(outputDir, type);
        
        // Buscar ZIPs recursivamente (incluye subcarpetas como plugins/system/, plugins/webservices/)
        const zips = this.findZipsRecursive(typeDir);
        
        zips.forEach(src => {
          const filename = path.basename(src);
          const fileBaseName = filename.replace(/\.v[\d.]+\.zip$/, '');
          
          // Solo copiar si el ZIP está en la lista de requeridos o si no hay manifest
          if (requiredZips.length === 0 || requiredZips.includes(fileBaseName)) {
            const dest = path.join(packageDir, filename);
            
            try {
              fs.copyFileSync(src, dest);
              this.logger.debug(`  Copiado: ${filename} → ${packageFolder}/`);
              copiedCount++;
            } catch (err) {
              this.logger.warn(`No se pudo copiar ${filename}: ${err.message}`);
            }
          }
        });
      }

      if (copiedCount > 0) {
        this.logger.section('ZIPs copiados al package');
        this.logger.success(`  ✓ ${copiedCount} ZIPs copiados a ${packageFolder}/ (filtrados por manifest)`);
      }

    } catch (err) {
      this.logger.warn(`Error al copiar ZIPs al package: ${err.message}`);
      // No detener la ejecución si falla la copia
    }
  }

  /**
   * Obtiene el directorio de salida configurado
   */
  getPackageOutputDir() {
    const projectValue = this.config.projectConfig.packageOutputDir;

    if (projectValue) {
      if (path.isAbsolute(projectValue)) {
        return projectValue;
      }
      return path.join(this.config.projectPath, projectValue);
    }

    return path.join(this.config.projectPath, 'releases');
  }

  /**
   * Recopila todos los directorios de extensiones configurados (SIN paquetes)
   */
  collectExtensionDirs() {
    const dirs = [];
    const projectConfig = this.config.projectConfig;
    const projectPath = this.config.projectPath;

    // Componentes - es UN SOLO directorio
    if (projectConfig.components.enabled
      && projectConfig.components.srcDir
      && fs.existsSync(projectConfig.components.srcDir)
      && isExtensionSelected(projectConfig.components.selection, path.basename(projectConfig.components.srcDir))) {
      dirs.push(projectConfig.components.srcDir);
    }

    // Módulos Frontend - múltiples directorio
    if (projectConfig.modules.site.enabled && projectConfig.modules.site.srcDir && fs.existsSync(projectConfig.modules.site.srcDir)) {
      const entries = fs.readdirSync(projectConfig.modules.site.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.modules.site.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.modules.site.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    // Módulos Backend
    if (projectConfig.modules.admin.enabled && projectConfig.modules.admin.srcDir && fs.existsSync(projectConfig.modules.admin.srcDir)) {
      const entries = fs.readdirSync(projectConfig.modules.admin.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.modules.admin.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.modules.admin.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    // Plugins - estructura grupo/plugin
    if (projectConfig.plugins.enabled && projectConfig.plugins.srcDir && fs.existsSync(projectConfig.plugins.srcDir)) {
      const groups = fs.readdirSync(projectConfig.plugins.srcDir);
      groups.forEach(group => {
        const groupPath = path.join(projectConfig.plugins.srcDir, group);
        if (!fs.statSync(groupPath).isDirectory()) return;
        
        const plugins = fs.readdirSync(groupPath);
        plugins.forEach(plugin => {
          const pluginPath = path.join(groupPath, plugin);
          if (fs.statSync(pluginPath).isDirectory()
            && isExtensionSelected(projectConfig.plugins.selection, plugin, group)) {
            dirs.push(pluginPath);
          }
        });
      });
    }

    // Plantillas Frontend
    if (projectConfig.templates.site.enabled && projectConfig.templates.site.srcDir && fs.existsSync(projectConfig.templates.site.srcDir)) {
      const entries = fs.readdirSync(projectConfig.templates.site.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.templates.site.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.templates.site.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    // Plantillas Backend
    if (projectConfig.templates.admin.enabled && projectConfig.templates.admin.srcDir && fs.existsSync(projectConfig.templates.admin.srcDir)) {
      const entries = fs.readdirSync(projectConfig.templates.admin.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.templates.admin.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.templates.admin.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    // Librerías
    if (projectConfig.libraries.enabled && projectConfig.libraries.srcDir && fs.existsSync(projectConfig.libraries.srcDir)) {
      const entries = fs.readdirSync(projectConfig.libraries.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.libraries.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.libraries.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    // NOTE: Paquetes NO se incluyen aquí - se empaquetan en FASE 3

    return dirs;
  }

  /**
   * Recopila SOLO los directorios de paquetes configurados
   * Se ejecuta después de empaquetar las extensiones
   */
  collectPackageDirs() {
    const dirs = [];
    const projectConfig = this.config.projectConfig;

    // Paquetes
    if (projectConfig.packages.enabled && projectConfig.packages.srcDir && fs.existsSync(projectConfig.packages.srcDir)) {
      const entries = fs.readdirSync(projectConfig.packages.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.packages.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.packages.selection, entry)) {
          dirs.push(subPath);
        }
      });
    }

    return dirs;
  }

  /**
   * Obtiene patrones a excluir del empaquetado
   */
  getExcludePatterns() {
    const ignorePatterns = this.config.projectConfig.ignorePatterns || [];
    const defaults = [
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
    ];

    if (!ignorePatterns || ignorePatterns.length === 0) {
      return defaults;
    }

    const userPatterns = ignorePatterns
      .map(p => p.trim())
      .filter(p => p)
      .flatMap((pattern) => this.expandExcludePattern(pattern));

    return [...new Set([...defaults, ...userPatterns])];
  }

  expandExcludePattern(pattern) {
    if (!pattern) {
      return [];
    }
    if (pattern.endsWith('/**') || pattern.includes('*') || pattern.includes('?')) {
      return [pattern];
    }
    return [pattern, `${pattern}/**`];
  }

  /**
   * Prepara los archivos ZIP para los packages
   * Busca la última versión de cada ZIP mencionado en el manifest y la copia sin versión
   */
  async preparePackageZips(packageDirs, outputDir) {
    try {
      const manifestUpdater = new ManifestUpdater(this.logger);
      
      this.logger.section('FASE 3.5: Preparando ZIPs para Packages');

      let processedCount = 0;

      for (const packageDir of packageDirs) {
        // Buscar el manifest del package
        const manifestPath = manifestUpdater.findPackageManifest(packageDir);
        
        if (!manifestPath) {
          this.logger.debug(`No se encontró manifest en ${packageDir}`);
          continue;
        }

        const manifestDir = path.dirname(manifestPath);

        this.logger.info(`Procesando: ${path.relative(this.config.projectPath, manifestPath)}`);

        // Extraer nombres de ZIPs del manifest usando XML parser (ignora automáticamente comentarios)
        const zipNames = await manifestUpdater.extractZipNamesFromManifest(manifestPath);

        if (zipNames.length === 0) {
          this.logger.debug('  No se encontraron referencias a ZIPs en el manifest');
          continue;
        }

        this.logger.info(`  Archivos esperados: ${zipNames.length}`);

        // Para cada ZIP esperado, buscar la última versión
        for (const zipName of zipNames) {
          // Extraer el nombre base sin versión
          // Ej: com_ortentrenamientos.zip → com_ortentrenamientos
          const baseName = zipName.replace('.zip', '');

          
          // Buscar el archivo con este nombre base en el directorio de releases
          const releasesDir = outputDir;
          if (!fs.existsSync(releasesDir)) {
            this.logger.warn(`    ✗ Directorio de releases no existe: ${releasesDir}`);
            continue;
          }

          // Buscar recursivamente en subdirectorios de releases
          let foundZip = null;
          const searchForZip = (dir) => {
            if (!fs.existsSync(dir)) return;
            
            const files = fs.readdirSync(dir);
            for (const file of files) {
              const fullPath = path.join(dir, file);
              const stat = fs.statSync(fullPath);
              
              if (stat.isDirectory()) {
                // Buscar recursivamente
                const result = searchForZip(fullPath);
                if (result) return result;
              } else if (file.startsWith(baseName) && file.endsWith('.zip')) {
                // Encontrado: baseName.vX.Y.Z.zip
                return fullPath;
              }
            }
            return null;
          };

          foundZip = searchForZip(releasesDir);

          if (foundZip) {
            // Copiar el ZIP encontrado al directorio del package sin versión
            const targetPath = path.join(manifestDir, zipName);
            
            // Solo copiar si no existe o si el origen es más nuevo
            let shouldCopy = !fs.existsSync(targetPath);
            if (!shouldCopy) {
              const sourceStats = fs.statSync(foundZip);
              const targetStats = fs.statSync(targetPath);
              shouldCopy = sourceStats.mtimeMs > targetStats.mtimeMs;
            }

            if (shouldCopy) {
              fs.copyFileSync(foundZip, targetPath);
              this.logger.success(`    ✓ ${zipName} (from ${path.basename(foundZip)})`);
              processedCount++;
            } else {
              this.logger.debug(`    → ${zipName} (ya existe y es actual)`);
            }
          } else {
            this.logger.warn(`    ✗ No se encontró: ${baseName}*.zip`);
          }
        }

        // Limpiar archivos versionados del directorio del package
        // Solo mantener los archivos sin versión que especifica el manifest
        const files = fs.readdirSync(manifestDir);
        for (const file of files) {
          if (file.endsWith('.zip')) {
            const fileBaseName = file.replace(/\.v[\d.]+\.zip$/, '.zip');
            
            // Si es un archivo versionado (contiene .vX.Y.Z.zip) y NO está en la lista de ZIP del manifest
            if (file !== fileBaseName && !zipNames.includes(file)) {
              const filePath = path.join(manifestDir, file);
              try {
                fs.unlinkSync(filePath);
                this.logger.debug(`    ✓ Eliminado: ${file} (versionado)`);
              } catch (err) {
                this.logger.warn(`    ✗ No se pudo eliminar: ${file}`);
              }
            }
          }
        }
      }

      if (processedCount > 0) {
        this.logger.success(`✓ ${processedCount} archivo(s) preparado(s) para packages`);
      }

    } catch (err) {
      this.logger.error(`Error al preparar ZIPs del package: ${err.message}`);
      this.logger.debug(err.stack);
    }
  }

  /**
   * Actualiza automáticamente el manifest del package con las versiones de los ZIPs
   */
  async updatePackageManifest(outputDir, extensionResults = []) {
    try {
      const manifestUpdater = new ManifestUpdater(this.logger);
      
      // Buscar el manifest del package
      const manifestPath = manifestUpdater.findPackageManifest(this.config.projectPath);
      
      if (!manifestPath) {
        this.logger.warn('No se encontró manifest del package, omitiendo actualización automática');
        return;
      }

      this.logger.section('Actualizando manifest del package');
      this.logger.info(`Manifest: ${path.relative(this.config.projectPath, manifestPath)}`);
      this.logger.info(`Releases: ${outputDir}`);

      const manifestEntries = manifestUpdater.buildManifestEntriesFromPackages(extensionResults);
      if (manifestEntries.length > 0) {
        const manifestContent = await manifestUpdater.readManifest(manifestPath);
        const syncResult = manifestUpdater.syncPackageManifestEntries(manifestContent, manifestEntries);
        if (!syncResult.success) {
          this.logger.warn(`No se pudo sincronizar entradas del manifest: ${syncResult.message}`);
        } else {
          await manifestUpdater.writeManifest(manifestPath, syncResult.updatedXml);
          this.logger.success(`✓ ${syncResult.message}`);
        }
      } else {
        this.logger.warn('No se generaron ZIPs de extensiones para sincronizar el manifest');
      }
      
      // Informar cuáles fueron los archivos generados
      const zipFiles = manifestUpdater.findAllZipFiles(outputDir);
      if (zipFiles.length > 0) {
        this.logger.success('✓ Archivos generados:');
        zipFiles.forEach(zip => {
          this.logger.info(`  ✓ ${zip.info.filename}`);
        });
      }

    } catch (err) {
      this.logger.error(`Error al actualizar manifest: ${err.message}`);
      this.logger.debug(err.stack);
      // No detener la ejecución si falla la actualización del manifest
    }
  }

  /**
   * Imprime resumen de empaquetado
   */
  printSummary(results, outputDir) {
    this.logger.section('RESUMEN DE EMPAQUETADO');

    const totalSize = results.reduce((sum, r) => sum + (r.size || 0), 0);
    const totalFiles = results.reduce((sum, r) => sum + (r.files || 0), 0);
    const successCount = results.filter(r => r.success).length;
    const errorCount = results.filter(r => !r.success).length;

    // Agrupar por tipo de extensión
    const byType = {};
    results.forEach(result => {
      const type = result.extensionInfo?.type || 'unknown';
      if (!byType[type]) {
        byType[type] = [];
      }
      byType[type].push(result);
    });

    this.logger.info('Paquetes generados por tipo:');
    
    Object.entries(byType).forEach(([type, typeResults]) => {
      const typeLabel = this.getTypeLabel(type);
      this.logger.info(`  ${typeLabel}:`);
      
      typeResults.forEach(result => {
        if (result.success) {
          const fileName = path.basename(result.path);
          const size = this.formatBytes(result.size);
          this.logger.success(`    ✓ ${fileName} (${size})`);
        } else {
          this.logger.error(`    ✗ ${result.extensionName}: Error - ${result.error}`);
          if (result.details) {
            this.logger.debug(`      Detalles: ${result.details}`);
          }
        }
      });
    });

    this.logger.section('Estadísticas');
    this.logger.info(`  Total: ${results.length} paquetes`);
    this.logger.info(`  Éxito: ${successCount}`);
    if (errorCount > 0) {
      this.logger.error(`  Errores: ${errorCount}`);
    }
    this.logger.info(`  Tamaño total: ${this.formatBytes(totalSize)}`);
    this.logger.info(`  Archivos: ~${totalFiles}`);
    this.logger.info(`  Ubicación: ${outputDir}`);
    this.logger.info(`  Estructura: Organizada por tipo de extensión`);
  }

  /**
   * Obtiene etiqueta legible del tipo de extensión
   */
  getTypeLabel(type) {
    const labels = {
      'component': '🔷 Componentes',
      'module': '📦 Módulos',
      'plugin': '🔌 Plugins',
      'template': '🎨 Plantillas',
      'package': '📋 Paquetes',
      'library': '📚 Librerías',
      'unknown': '❓ Otros'
    };
    return labels[type] || labels['unknown'];
  }

  /**
   * Formato de bytes legible
   */
  formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }
}

// Ejecutar
const manager = new PackageManager();
manager.run();
