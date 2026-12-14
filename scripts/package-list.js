#!/usr/bin/env node

require('dotenv').config({ path: __dirname + '/../.env' });

const path = require('path');
const fs = require('fs');
const Logger = require('../lib/logger');
const ConfigLoader = require('../lib/config-loader');
const Packager = require('../lib/packager');
const { isExtensionSelected } = require('../lib/extensions-config');

class PackageListManager {
  constructor() {
    this.logger = new Logger({ level: process.env.LOG_LEVEL || 'info' });
  }

  async run() {
    try {
      this.logger.section('JOOMLA EXTENSION PACKAGE LIST');

      // Cargar configuración
      this.logger.info('Cargando configuración...');
      this.config = new ConfigLoader(process.cwd());

      this.logger.info(`Proyecto: ${this.config.projectConfig.projectName}`);
      this.logger.info(`Ruta proyecto: ${this.config.projectPath}`);

      // Recopilar extensiones
      const extensions = this.collectExtensionInfo();

      if (extensions.length === 0) {
        this.logger.warn('No se encontraron extensiones para empaquetar');
        return;
      }

      this.printExtensionsList(extensions);

      // Validaciones adicionales
      this.validateStructure(extensions);

    } catch (err) {
      this.logger.error(`Error: ${err.message}`);
      this.logger.debug(err.stack);
      process.exit(1);
    }
  }

  collectExtensionInfo() {
    const extensions = [];
    const projectConfig = this.config.projectConfig;
    const packager = new Packager(this.logger);

    // Componentes - UN SOLO
    if (projectConfig.components.enabled
      && projectConfig.components.srcDir
      && fs.existsSync(projectConfig.components.srcDir)
      && isExtensionSelected(projectConfig.components.selection, path.basename(projectConfig.components.srcDir))) {
      this.addExtensionInfo(extensions, 'component', path.basename(projectConfig.components.srcDir), projectConfig.components.srcDir, packager);
    }

    // Módulos Frontend
    if (projectConfig.modules.site.enabled && projectConfig.modules.site.srcDir && fs.existsSync(projectConfig.modules.site.srcDir)) {
      const entries = fs.readdirSync(projectConfig.modules.site.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.modules.site.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.modules.site.selection, entry)) {
          this.addExtensionInfo(extensions, 'module-site', entry, subPath, packager);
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
          this.addExtensionInfo(extensions, 'module-admin', entry, subPath, packager);
        }
      });
    }

    // Plugins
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
            this.addExtensionInfo(extensions, `plugin-${group}`, plugin, pluginPath, packager);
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
          this.addExtensionInfo(extensions, 'template-site', entry, subPath, packager);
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
          this.addExtensionInfo(extensions, 'template-admin', entry, subPath, packager);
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
          this.addExtensionInfo(extensions, 'library', entry, subPath, packager);
        }
      });
    }

    // Paquetes
    if (projectConfig.packages.enabled && projectConfig.packages.srcDir && fs.existsSync(projectConfig.packages.srcDir)) {
      const entries = fs.readdirSync(projectConfig.packages.srcDir);
      entries.forEach(entry => {
        const subPath = path.join(projectConfig.packages.srcDir, entry);
        if (fs.statSync(subPath).isDirectory()
          && isExtensionSelected(projectConfig.packages.selection, entry)) {
          this.addExtensionInfo(extensions, 'package', entry, subPath, packager);
        }
      });
    }

    return extensions;
  }

  addExtensionInfo(extensions, type, name, dirPath, packager) {
    const relPath = path.relative(this.config.projectPath, dirPath);
    const manifest = packager.findManifestFile(dirPath);
    const version = manifest ? packager.extractVersionFromManifest(manifest) : null;
    const fileCount = packager.countFilesRecursive(dirPath);

    extensions.push({
      name,
      type,
      path: relPath,
      manifest: manifest ? path.basename(manifest) : 'N/A',
      version: version || 'unknown',
      files: fileCount
    });
  }

  printExtensionsList(extensions) {
    this.logger.section('Extensiones a empaquetar');

    // Agrupar por tipo
    const groups = {};
    extensions.forEach(ext => {
      if (!groups[ext.type]) {
        groups[ext.type] = [];
      }
      groups[ext.type].push(ext);
    });

    // Imprimir por grupo
    Object.keys(groups).sort().forEach(type => {
      const displayType = this.getDisplayType(type);
      this.logger.info(`\n${displayType}:`);
      
      groups[type].forEach(ext => {
        const icon = ext.version !== 'unknown' ? '📦' : '⚠️';
        const version = ext.version !== 'unknown' ? ` v${ext.version}` : '';
        this.logger.info(`  ${icon} ${ext.name}${version}`);
        this.logger.debug(`     Ruta: ${ext.path}`);
        this.logger.debug(`     Manifest: ${ext.manifest}`);
        this.logger.debug(`     Archivos: ${ext.files}`);
      });
    });

    // Resumen
    this.logger.section('Resumen');
    this.logger.info(`Total de extensiones: ${extensions.length}`);
    
    const withVersion = extensions.filter(e => e.version !== 'unknown').length;
    const withoutVersion = extensions.length - withVersion;
    
    if (withVersion > 0) {
      this.logger.info(`  ✓ Con versión: ${withVersion}`);
    }
    if (withoutVersion > 0) {
      this.logger.warn(`  ⚠️ Sin versión (se usará nombre sin versión): ${withoutVersion}`);
    }
  }

  getDisplayType(type) {
    const names = {
      'component': 'Componentes',
      'module-site': 'Módulos - Frontend',
      'module-admin': 'Módulos - Backend',
      'plugin-system': 'Plugins - System',
      'plugin-content': 'Plugins - Content',
      'plugin-editor': 'Plugins - Editor',
      'plugin-webservices': 'Plugins - Webservices',
      'plugin-extension': 'Plugins - Extension',
      'plugin-user': 'Plugins - User',
      'plugin-search': 'Plugins - Search',
      'template-site': 'Plantillas - Frontend',
      'template-admin': 'Plantillas - Backend',
      'library': 'Librerías',
      'package': 'Paquetes'
    };
    return names[type] || type;
  }

  validateStructure(extensions) {
    this.logger.section('Validación de estructura');

    let warnings = 0;

    extensions.forEach(ext => {
      if (ext.files === 0) {
        this.logger.warn(`${ext.name}: No contiene archivos`);
        warnings++;
      }
      if (ext.version === 'unknown') {
        this.logger.warn(`${ext.name}: No se pudo determinar la versión (manifest no encontrado)`);
        warnings++;
      }
      if (!ext.manifest || ext.manifest === 'N/A') {
        this.logger.warn(`${ext.name}: No tiene archivo manifest XML`);
        warnings++;
      }
    });

    if (warnings === 0) {
      this.logger.success('✓ Todas las extensiones están bien estructuradas');
    } else {
      this.logger.info(`⚠️ Se encontraron ${warnings} advertencia(s)`);
    }
  }
}

// Ejecutar
const manager = new PackageListManager();
manager.run();
