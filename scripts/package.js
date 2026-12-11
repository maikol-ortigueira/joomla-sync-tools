#!/usr/bin/env node

require('dotenv').config({ path: __dirname + '/../.env' });

const path = require('path');
const fs = require('fs');
const Logger = require('../lib/logger');
const ConfigLoader = require('../lib/config-loader');
const Packager = require('../lib/packager');
const ManifestUpdater = require('../lib/manifest-updater');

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
        useManifestVersion: true,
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
      // FASE 3: Recopilar y empaquetar PAQUETES
      // ============================================================
      const packageDirs = this.collectPackageDirs();
      
      let packageResults = [];
      if (packageDirs.length > 0) {
        this.logger.section('FASE 3: Empaquetando Packages');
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
      // FASE 4: Actualizar manifest del package automáticamente
      // ============================================================
      this.logger.section('FASE 4: Actualizando manifests');
      await this.updatePackageManifest(outputDir);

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
      let copiedCount = 0;
      
      // Tipos de extensiones a procesar
      const extensionTypes = ['components', 'plugins', 'modules', 'templates', 'libraries'];
      
      for (const type of extensionTypes) {
        const typeDir = path.join(outputDir, type);
        
        // Buscar ZIPs recursivamente (incluye subcarpetas como plugins/system/, plugins/webservices/)
        const zips = this.findZipsRecursive(typeDir);
        
        zips.forEach(src => {
          const filename = path.basename(src);
          const dest = path.join(packageDir, filename);
          
          try {
            fs.copyFileSync(src, dest);
            this.logger.debug(`  Copiado: ${filename} → ${packageFolder}/`);
            copiedCount++;
          } catch (err) {
            this.logger.warn(`No se pudo copiar ${filename}: ${err.message}`);
          }
        });
      }

      if (copiedCount > 0) {
        this.logger.section('ZIPs copiados al package');
        this.logger.success(`  ✓ ${copiedCount} ZIPs copiados a ${packageFolder}/`);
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
    if (projectConfig.components.enabled && projectConfig.components.srcDir && fs.existsSync(projectConfig.components.srcDir)) {
      dirs.push(projectConfig.components.srcDir);
    }

    // Módulos Frontend - múltiples directorio
    if (projectConfig.modules.site.enabled && projectConfig.modules.site.srcDir && fs.existsSync(projectConfig.modules.site.srcDir)) {
      const entries = fs.readdirSync(projectConfig.modules.site.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.modules.site.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()) {
          dirs.push(subPath);
        }
      });
    }

    // Módulos Backend
    if (projectConfig.modules.admin.enabled && projectConfig.modules.admin.srcDir && fs.existsSync(projectConfig.modules.admin.srcDir)) {
      const entries = fs.readdirSync(projectConfig.modules.admin.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.modules.admin.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()) {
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
          if (fs.statSync(pluginPath).isDirectory()) {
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
        if (fs.statSync(subPath).isDirectory()) {
          dirs.push(subPath);
        }
      });
    }

    // Plantillas Backend
    if (projectConfig.templates.admin.enabled && projectConfig.templates.admin.srcDir && fs.existsSync(projectConfig.templates.admin.srcDir)) {
      const entries = fs.readdirSync(projectConfig.templates.admin.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.templates.admin.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()) {
          dirs.push(subPath);
        }
      });
    }

    // Librerías
    if (projectConfig.libraries.enabled && projectConfig.libraries.srcDir && fs.existsSync(projectConfig.libraries.srcDir)) {
      const entries = fs.readdirSync(projectConfig.libraries.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.libraries.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()) {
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
        if (fs.statSync(subPath).isDirectory()) {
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
      '.DS_Store'
    ];

    if (!ignorePatterns || ignorePatterns.length === 0) {
      return defaults;
    }

    const userPatterns = ignorePatterns
      .map(p => p.trim())
      .filter(p => p)
      .map(p => p.endsWith('/**') ? p : `${p}/**`);

    return [...defaults, ...userPatterns];
  }

  /**
   * Actualiza automáticamente el manifest del package con las versiones de los ZIPs
   */
  async updatePackageManifest(outputDir) {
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

      // Actualizar manifest
      const updateResult = await manifestUpdater.updateManifestWithZipVersions(manifestPath, outputDir);

      if (updateResult.success) {
        this.logger.success('✓ Manifest actualizado correctamente');
        
        // Mostrar detalles de actualización
        updateResult.details.forEach(detail => {
          this.logger.info(`  ${detail}`);
        });

        updateResult.updated.forEach(update => {
          this.logger.info(
            `  ✓ ${update.id}: v${update.oldVersion || '?'} → v${update.newVersion}`
          );
        });
      } else {
        if (updateResult.errors.length > 0) {
          this.logger.warn('No se pudo actualizar el manifest:');
          updateResult.errors.forEach(error => {
            this.logger.error(`  ✗ ${error}`);
          });
        } else {
          this.logger.warn('No se realizó actualización del manifest');
        }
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
