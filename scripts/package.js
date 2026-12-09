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

      // Recopilar extensiones a empaquetar
      const extensionDirs = this.collectExtensionDirs();
      
      if (extensionDirs.length === 0) {
        this.logger.warn('No se encontraron extensiones para empaquetar');
        return;
      }

      this.logger.info(`Extensiones encontradas: ${extensionDirs.length}`);
      extensionDirs.forEach(dir => {
        this.logger.debug(`  - ${path.relative(this.config.projectPath, dir)}`);
      });

      // Crear empaquetador
      const packager = new Packager(this.logger);

      // Opciones de empaquetado
      const options = {
        useManifestVersion: true,
        excludePatterns: this.getExcludePatterns(),
        basePath: this.config.projectPath,
        organizeByType: true  // Organizar por tipo de extensión
      };

      // Empaquetar
      const results = await packager.packageMultiple(extensionDirs, outputDir, options);

      // Actualizar manifest del package automáticamente
      await this.updatePackageManifest(outputDir);

      // Resumen
      this.printSummary(results, outputDir);

      const hasErrors = results.some(r => !r.success);
      process.exit(hasErrors ? 1 : 0);

    } catch (err) {
      this.logger.error(`Error fatal: ${err.message}`);
      this.logger.debug(err.stack);
      process.exit(1);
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
   * Recopila todos los directorios de extensiones configurados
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
