const fs = require('fs');
const path = require('path');

class Mapper {
  constructor(logger) {
    this.logger = logger;
  }

  copy(mappings) {
    this.logger.section('Copiando archivos de desarrollo a Joomla');

    let totalFiles = 0;
    let totalErrors = 0;

    mappings.forEach(mapping => {
      if (!fs.existsSync(mapping.src)) {
        this.logger.warn(`Carpeta no encontrada: ${mapping.name}`);
        return;
      }

      if (mapping.cleanupDirs) {
        mapping.cleanupDirs.forEach(dir => {
          if (fs.existsSync(dir)) {
            fs.rmSync(dir, { recursive: true, force: true });
          }
        });
      }

      this.logger.info(`${mapping.name}...`);
      const result = fs.statSync(mapping.src).isDirectory()
        ? this.copyDirectory(mapping.src, mapping.dest)
        : this.copyFile(mapping.src, mapping.dest);
      
      totalFiles += result.files;
      totalErrors += result.errors;

      if (result.errors === 0) {
        this.logger.success(`${mapping.name}: ${result.files} archivo(s) copiado(s)`);
      } else {
        this.logger.warn(`${mapping.name}: ${result.files} copiado(s), ${result.errors} error(es)`);
      }
    });

    this.logger.section(`✓ Sincronización completada: ${totalFiles} archivos, ${totalErrors} errores`);
    return { totalFiles, totalErrors };
  }

  copyDirectory(src, dest) {
    let files = 0;
    let errors = 0;

    try {
      this.ensureDir(dest);
      const entries = fs.readdirSync(src);

      entries.forEach(entry => {
        const srcPath = path.join(src, entry);
        const destPath = path.join(dest, entry);
        const stat = fs.statSync(srcPath);

        try {
          if (stat.isDirectory()) {
            const result = this.copyDirectory(srcPath, destPath);
            files += result.files;
            errors += result.errors;
          } else {
            fs.copyFileSync(srcPath, destPath);
            files++;
          }
        } catch (err) {
          this.logger.debug(`Error copiando ${entry}: ${err.message}`);
          errors++;
        }
      });
    } catch (err) {
      this.logger.debug(`Error en copyDirectory: ${err.message}`);
      errors++;
    }

    return { files, errors };
  }

  copyFile(src, dest) {
    try {
      this.ensureDir(path.dirname(dest));
      fs.copyFileSync(src, dest);
      return { files: 1, errors: 0 };
    } catch (err) {
      this.logger.debug(`Error copiando ${path.basename(src)}: ${err.message}`);
      return { files: 0, errors: 1 };
    }
  }

  createSymlinks(mappings) {
    this.logger.section('Creando enlaces simbólicos');

    mappings.forEach(mapping => {
      if (!fs.existsSync(mapping.src)) {
        this.logger.warn(`Carpeta no encontrada: ${mapping.name}`);
        return;
      }

      try {
        this.ensureDir(path.dirname(mapping.dest));

        if (mapping.cleanupDirs) {
          mapping.cleanupDirs.forEach(dir => {
            if (fs.existsSync(dir)) {
              fs.rmSync(dir, { recursive: true, force: true });
            }
          });
        }

        if (fs.existsSync(mapping.dest)) {
          const stat = fs.lstatSync(mapping.dest);
          if (stat.isSymbolicLink()) {
            this.logger.info(`Enlace ya existe: ${mapping.name}`);
            return;
          }
          this.logger.warn(`${mapping.dest} existe pero no es un enlace`);
          return;
        }

        const symlinkType = fs.statSync(mapping.src).isDirectory() ? 'dir' : 'file';
        fs.symlinkSync(mapping.src, mapping.dest, symlinkType);
        this.logger.success(`Enlace creado: ${mapping.name}`);
      } catch (err) {
        this.logger.error(`Error creando enlace para ${mapping.name}: ${err.message}`);
      }
    });
  }

  ensureDir(dir) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

module.exports = Mapper;
