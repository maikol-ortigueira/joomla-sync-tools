#!/usr/bin/env node

require('dotenv').config({ path: __dirname + '/../.env' });

const path = require('path');
const fs = require('fs');
const Logger = require('../lib/logger');
const ConfigLoader = require('../lib/config-loader');
const Packager = require('../lib/packager');
const ManifestUpdater = require('../lib/manifest-updater');
const VariantBuilder = require('../lib/variant-builder');
const {
  collectExtensionDirs,
  collectPackageDirs
} = require('../lib/extension-discovery');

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
      const activeVariants = this.getActiveVariants();
      const allResults = [];

      if (activeVariants.length === 0) {
        const result = await this.runPackagingPipeline({
          projectConfig: this.config.projectConfig,
          projectPath: this.config.projectPath,
          outputDir
        });
        allResults.push(...result);
      } else {
        const builder = new VariantBuilder(this.logger);
        const variantsRoot = path.join(this.config.projectPath, '.build', 'variants');
        for (const [variantName, variantConfig] of activeVariants) {
          this.logger.section(`VARIANTE: ${variantName}`);
          const stagingRoot = path.join(variantsRoot, variantName);
          try {
            builder.buildVariant({
              sourceRoot: this.config.projectPath,
              stagingRoot,
              layers: variantConfig.layers || [],
              excludePatterns: variantConfig.excludePatterns || []
            });
            const variantProjectConfig = this.buildVariantProjectConfig(stagingRoot);
            const variantOutputDir = path.join(outputDir, variantName);
            const result = await this.runPackagingPipeline({
              projectConfig: variantProjectConfig,
              projectPath: stagingRoot,
              outputDir: variantOutputDir,
              extraExcludePatterns: variantConfig.excludePatterns || []
            });
            allResults.push(...result);
          } finally {
            builder.cleanup(stagingRoot);
          }
        }
      }

      const hasErrors = allResults.some((result) => !result.success);
      process.exit(hasErrors ? 1 : 0);

    } catch (err) {
      this.logger.error(`Error fatal: ${err.message}`);
      this.logger.debug(err.stack);
      process.exit(1);
    }

    async runPackagingPipeline({
      projectConfig,
      projectPath,
      outputDir,
      extraExcludePatterns = []
    }) {
      const packager = new Packager(this.logger);
      const options = {
        useManifestVersion: projectConfig.packageUseVersion,
        excludePatterns: this.getExcludePatterns(projectConfig, extraExcludePatterns),
        basePath: projectPath,
        organizeByType: true
      };

      const extensionDirs = this.collectExtensionDirs(projectConfig);

      let extensionResults = [];
      if (extensionDirs.length > 0) {
        this.logger.section('FASE 1: Empaquetando Extensiones');
        this.logger.info(`Extensiones encontradas: ${extensionDirs.length}`);
        extensionDirs.forEach((dir) => {
          this.logger.debug(`  - ${path.relative(projectPath, dir)}`);
        });
        extensionResults = await packager.packageMultiple(extensionDirs, outputDir, options);
      } else {
        this.logger.warn('No se encontraron extensiones para empaquetar');
      }

      const packageDirs = this.collectPackageDirs(projectConfig);

      this.logger.section('FASE 2: Copiando ZIPs al package');
      await this.copyExtensionZipsToPackage(outputDir, packageDirs);

      if (packageDirs.length > 0) {
        await this.preparePackageZips(packageDirs, outputDir, projectPath);
      }

      let packageResults = [];
      if (packageDirs.length > 0) {
        this.logger.section('FASE 4: Empaquetando Packages');
        this.logger.info(`Packages encontrados: ${packageDirs.length}`);
        packageDirs.forEach((dir) => {
          this.logger.debug(`  - ${path.relative(projectPath, dir)}`);
        });
        packageResults = await packager.packageMultiple(packageDirs, outputDir, options);
      } else {
        this.logger.warn('No se encontraron packages para empaquetar');
      }

      this.logger.section('FASE 5: Actualizando manifests');
      await this.updatePackageManifest(outputDir, extensionResults, packageDirs, projectPath);

      const results = [...extensionResults, ...packageResults];
      this.printSummary(results, outputDir);
      return results;
    }

    getActiveVariants() {
      return Object.entries(this.config.projectConfig.variants || {})
        .filter(([, variant]) => variant.enabled !== false);
    }

    buildVariantProjectConfig(stagingRoot) {
      const original = this.config.projectConfig;
      const resolveSrcDir = (relativePath) => (
        relativePath ? path.join(stagingRoot, relativePath) : null
      );

      return {
        ...original,
        components: {
          ...original.components,
          srcDir: resolveSrcDir(original.componentsDir)
        },
        modules: {
          site: {
            ...original.modules.site,
            srcDir: resolveSrcDir(original.modulesSiteDir)
          },
          admin: {
            ...original.modules.admin,
            srcDir: resolveSrcDir(original.modulesAdminDir)
          }
        },
        plugins: {
          ...original.plugins,
          srcDir: resolveSrcDir(original.pluginsDir)
        },
        templates: {
          site: {
            ...original.templates.site,
            srcDir: resolveSrcDir(original.templatesSiteDir)
          },
          admin: {
            ...original.templates.admin,
            srcDir: resolveSrcDir(original.templatesAdminDir)
          }
        },
        libraries: {
          ...original.libraries,
          srcDir: resolveSrcDir(original.librariesDir)
        },
        packages: {
          ...original.packages,
          srcDir: resolveSrcDir(original.packagesDir)
        },
        media: {
          ...original.media,
          srcDir: resolveSrcDir(original.mediaDir)
        }
      };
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
  async copyExtensionZipsToPackage(outputDir, packageDirs = []) {
    try {
      if (packageDirs.length === 0) {
        return;
      }

      const manifestUpdater = new ManifestUpdater(this.logger);
      const allExtensionZips = this.findExtensionZipPaths(outputDir);
      let copiedCount = 0;
      
      for (const packageDir of packageDirs) {
        const packageName = path.basename(packageDir);
        const manifestPath = manifestUpdater.findPackageManifest(packageDir);
        let requiredZips = [];

        if (manifestPath) {
          const zipNames = await manifestUpdater.extractZipNamesFromManifest(manifestPath);
          requiredZips = zipNames.map(name => name.replace('.zip', ''));
        }

        allExtensionZips.forEach((src) => {
          const filename = path.basename(src);
          const zipInfo = manifestUpdater.extractVersionFromZipName(src);
          const fileBaseName = zipInfo.name;
          
          if (requiredZips.length === 0 || requiredZips.includes(fileBaseName)) {
            const dest = path.join(packageDir, filename);
            
            try {
              fs.copyFileSync(src, dest);
              this.logger.debug(`  Copiado: ${filename} → ${packageName}/`);
              copiedCount++;
            } catch (err) {
              this.logger.warn(`No se pudo copiar ${filename}: ${err.message}`);
            }
          }
        });
      }

      if (copiedCount > 0) {
        this.logger.section('ZIPs copiados al package');
        this.logger.success(`  ✓ ${copiedCount} ZIPs copiados a ${packageDirs.length} package(s) (filtrados por manifest)`);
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
  collectExtensionDirs(projectConfig = this.config.projectConfig) {
    return collectExtensionDirs(projectConfig);
  }

  /**
   * Recopila SOLO los directorios de paquetes configurados
   * Se ejecuta después de empaquetar las extensiones
   */
  collectPackageDirs(projectConfig = this.config.projectConfig) {
    return collectPackageDirs(projectConfig);
  }

  /**
   * Obtiene patrones a excluir del empaquetado
   */
  getExcludePatterns(projectConfig = this.config.projectConfig, extraPatterns = []) {
    const ignorePatterns = projectConfig.ignorePatterns || [];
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

    const userPatterns = [...ignorePatterns, ...extraPatterns]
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
  async preparePackageZips(packageDirs, outputDir, projectPath = this.config.projectPath) {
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

        this.logger.info(`Procesando: ${path.relative(projectPath, manifestPath)}`);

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

          const zipCandidates = manifestUpdater.findMatchingZipCandidates(releasesDir, baseName);
          const preferredZip = manifestUpdater.selectPreferredZip(zipCandidates);

          if (preferredZip) {
            // Copiar el ZIP encontrado al directorio del package sin versión
            const targetPath = path.join(manifestDir, zipName);
            
            // Solo copiar si no existe o si el origen es más nuevo
            let shouldCopy = !fs.existsSync(targetPath);
            if (!shouldCopy) {
              const sourceStats = fs.statSync(preferredZip.path);
              const targetStats = fs.statSync(targetPath);
              shouldCopy = sourceStats.mtimeMs > targetStats.mtimeMs;
            }

            if (shouldCopy) {
              fs.copyFileSync(preferredZip.path, targetPath);
              this.logger.success(`    ✓ ${zipName} (from ${path.basename(preferredZip.path)}; ${preferredZip.reason})`);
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
  async updatePackageManifest(outputDir, extensionResults = [], packageDirs = [], projectPath = this.config.projectPath) {
    try {
      const manifestUpdater = new ManifestUpdater(this.logger);

      if (packageDirs.length === 0) {
        this.logger.warn('No se encontró manifest del package, omitiendo actualización automática');
        return;
      }

      const manifestEntries = manifestUpdater.buildManifestEntriesFromPackages(extensionResults);
      if (manifestEntries.length === 0) {
        this.logger.warn('No se generaron ZIPs de extensiones para sincronizar el manifest');
      } else {
        this.logger.section('Actualizando manifests de package');
        this.logger.info(`Releases: ${outputDir}`);

        for (const packageDir of packageDirs) {
          const manifestPath = manifestUpdater.findPackageManifest(packageDir);
          if (!manifestPath) {
            this.logger.warn(`No se encontró manifest en ${path.relative(projectPath, packageDir)}`);
            continue;
          }
          this.logger.info(`Manifest: ${path.relative(projectPath, manifestPath)}`);
          const manifestContent = await manifestUpdater.readManifest(manifestPath);
          const syncResult = manifestUpdater.syncPackageManifestEntries(manifestContent, manifestEntries);
          if (!syncResult.success) {
            this.logger.warn(`No se pudo sincronizar entradas del manifest: ${syncResult.message}`);
          } else {
            await manifestUpdater.writeManifest(manifestPath, syncResult.updatedXml);
            this.logger.success(`✓ ${syncResult.message}`);
          }
        }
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

    findExtensionZipPaths(outputDir) {
      const extensionTypes = ['components', 'plugins', 'modules', 'templates', 'libraries'];
      const zips = [];
      for (const type of extensionTypes) {
        zips.push(...this.findZipsRecursive(path.join(outputDir, type)));
      }
      return zips;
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
