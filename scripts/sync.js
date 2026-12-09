#!/usr/bin/env node

require('dotenv').config({ path: __dirname + '/../.env' });

const path = require('path');
const Logger = require('../lib/logger');
const ConfigLoader = require('../lib/config-loader');
const Mapper = require('../lib/mapper');
const FileWatcher = require('../lib/watcher');

class SyncManager {
  constructor() {
    this.logger = new Logger({ level: process.env.LOG_LEVEL || 'info' });
    this.logger.section('JOOMLA FILE SYNC SYSTEM v1.0.0');
  }

  async run() {
    try {
      // Cargar configuración
      this.logger.info('Cargando configuración...');
      this.config = new ConfigLoader(process.cwd());

      this.logger.info(`Proyecto: ${this.config.projectConfig.projectName}`);
      this.logger.info(`Joomla Root: ${this.config.projectConfig.joomlaRoot}`);
      this.logger.info(`Modo: ${this.config.systemConfig.syncMode.toUpperCase()}`);

      // Obtener mapeos
      const mappings = this.config.getMappings();
      if (mappings.length === 0) {
        this.logger.warn('No hay mapeos configurados');
        return;
      }

      this.logger.info(`Mapeos configurados: ${mappings.length}`);
      mappings.forEach(m => this.logger.debug(`  - ${m.name}`));

      // Ejecutar según el modo
      switch (this.config.systemConfig.syncMode) {
        case 'copy':
          this.runCopyMode(mappings);
          break;
        case 'symlinks':
          this.runSymlinksMode(mappings);
          break;
        case 'watch-sync':
          this.runWatchMode(mappings);
          break;
        default:
          throw new Error(`Modo desconocido: ${this.config.systemConfig.syncMode}`);
      }

    } catch (err) {
      this.logger.error(`Error fatal: ${err.message}`);
      if (this.config?.systemConfig?.debug) {
        console.error(err.stack);
      }
      process.exit(1);
    }
  }

  runCopyMode(mappings) {
    const mapper = new Mapper(this.logger);
    mapper.copy(mappings);
  }

  runSymlinksMode(mappings) {
    const mapper = new Mapper(this.logger);
    mapper.createSymlinks(mappings);
  }

  runWatchMode(mappings) {
    // Copia inicial
    const mapper = new Mapper(this.logger);
    if (this.config.projectConfig.autoSync) {
      mapper.copy(mappings);
    }

    // Iniciar vigilancia
    const watcher = new FileWatcher(this.logger, this.config);
    watcher.startWatching(mappings);

    // Manejar señales
    process.on('SIGINT', () => {
      this.logger.info('\nDeteniendo sincronización...');
      watcher.close();
      process.exit(0);
    });
  }
}

// Ejecutar
const manager = new SyncManager();
manager.run();
