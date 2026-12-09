const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');

class FileWatcher {
  constructor(logger, config) {
    this.logger = logger;
    this.config = config;
    this.watchers = [];
  }

  startWatching(mappings) {
    this.logger.section(`Iniciando vigilancia (${mappings.length} mapeos)`);

    mappings.forEach(mapping => {
      if (!fs.existsSync(mapping.src)) {
        this.logger.warn(`Carpeta fuente no encontrada: ${mapping.name}`, { path: mapping.src });
        return;
      }

      const watcher = chokidar.watch(mapping.src, {
        ignored: (p) => this.shouldIgnore(p),
        persistent: true,
        awaitWriteFinish: {
          stabilityThreshold: this.config.systemConfig.writeStabilityThreshold,
          pollInterval: 100
        }
      });

      watcher
        .on('add', (file) => this.onFileAdd(file, mapping))
        .on('change', (file) => this.onFileChange(file, mapping))
        .on('unlink', (file) => this.onFileDelete(file, mapping))
        .on('ready', () => {
          this.logger.success(`${mapping.name} sincronizado (vigilando)`);
        })
        .on('error', (err) => {
          this.logger.error(`Error en vigilancia (${mapping.name}): ${err.message}`);
        });

      this.watchers.push(watcher);
    });

    this.logger.section('✓ Sistema de vigilancia activo (Ctrl+C para detener)');
  }

  shouldIgnore(filepath) {
    const basename = path.basename(filepath);
    return this.config.projectConfig.ignorePatterns.some(pattern => {
      if (basename.startsWith('.') && pattern === '.git') return false;
      return basename.includes(pattern) || filepath.includes(pattern);
    });
  }

  onFileAdd(file, mapping) {
    const destPath = this.getDestinationPath(file, mapping);
    this.copyFile(file, destPath, 'add');
  }

  onFileChange(file, mapping) {
    const destPath = this.getDestinationPath(file, mapping);
    this.copyFile(file, destPath, 'change');
  }

  onFileDelete(file, mapping) {
    const destPath = this.getDestinationPath(file, mapping);
    this.deleteFile(destPath);
  }

  getDestinationPath(file, mapping) {
    if (fs.existsSync(mapping.src) && fs.statSync(mapping.src).isFile()) {
      return mapping.dest;
    }

    const relPath = path.relative(mapping.src, file);
    return path.join(mapping.dest, relPath);
  }

  copyFile(src, dest, action = 'copy') {
    try {
      this.ensureDir(path.dirname(dest));
      fs.copyFileSync(src, dest);
      
      const relSrc = this.logger.relPath(src, this.config.systemConfig.projectPath);
      const relDest = this.logger.relPath(dest, this.config.projectConfig.joomlaRoot);
      
      this.logger.success(`${relSrc} → ${relDest}`);
    } catch (err) {
      this.logger.error(`Error al copiar ${path.basename(src)}: ${err.message}`);
    }
  }

  deleteFile(dest) {
    try {
      if (fs.existsSync(dest)) {
        fs.unlinkSync(dest);
        const relPath = this.logger.relPath(dest, this.config.projectConfig.joomlaRoot);
        this.logger.info(`Eliminado: ${relPath}`);
      }
    } catch (err) {
      this.logger.error(`Error al eliminar: ${err.message}`);
    }
  }

  ensureDir(dir) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  close() {
    this.logger.info('Cerrando vigilancia...');
    this.watchers.forEach(w => w.close());
  }
}

module.exports = FileWatcher;
