const fs = require('fs');
const path = require('path');
const { shouldMatchAnyPathPattern } = require('./path-matcher');

class VariantBuilder {
  constructor(logger) {
    this.logger = logger;
    this.baseIgnorePatterns = ['.git/**', 'node_modules/**', 'releases/**', '.build/**'];
  }

  buildVariant({ sourceRoot, stagingRoot, layers = [], excludePatterns = [] }) {
    if (!fs.existsSync(sourceRoot)) {
      throw new Error(`Variant source root does not exist: ${sourceRoot}`);
    }

    fs.rmSync(stagingRoot, { recursive: true, force: true });
    fs.mkdirSync(stagingRoot, { recursive: true });
    this.copyRecursive(sourceRoot, stagingRoot, sourceRoot, this.baseIgnorePatterns);

    for (const layer of layers) {
      const sourceLayerPath = path.join(sourceRoot, layer.from);
      if (!fs.existsSync(sourceLayerPath)) {
        throw new Error(`Variant layer source does not exist: ${sourceLayerPath}`);
      }
      const targetLayerPath = path.join(stagingRoot, layer.to || '.');
      fs.mkdirSync(targetLayerPath, { recursive: true });
      this.copyRecursive(sourceLayerPath, targetLayerPath, sourceLayerPath, []);
      this.logger.debug(`Layer applied: ${layer.from} -> ${layer.to || '.'}`);
    }

    if (excludePatterns.length > 0) {
      this.removePatterns(stagingRoot, excludePatterns);
    }
  }

  removePatterns(rootDir, patterns = []) {
    if (!patterns.length) {
      return;
    }

    const visit = (dir) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(rootDir, fullPath).replaceAll('\\', '/');
        if (shouldMatchAnyPathPattern(relPath, patterns)) {
          fs.rmSync(fullPath, { recursive: true, force: true });
          continue;
        }
        if (entry.isDirectory()) {
          visit(fullPath);
        }
      }
    };

    visit(rootDir);
  }

  cleanup(stagingRoot) {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
  }

  copyRecursive(sourceDir, targetDir, baseSourceDir, ignorePatterns) {
    const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
    for (const entry of entries) {
      const sourcePath = path.join(sourceDir, entry.name);
      const relativePath = path.relative(baseSourceDir, sourcePath).replaceAll('\\', '/');
      if (shouldMatchAnyPathPattern(relativePath, ignorePatterns)) {
        continue;
      }

      const targetPath = path.join(targetDir, entry.name);
      if (entry.isDirectory()) {
        fs.mkdirSync(targetPath, { recursive: true });
        this.copyRecursive(sourcePath, targetPath, baseSourceDir, ignorePatterns);
      } else {
        fs.copyFileSync(sourcePath, targetPath);
      }
    }
  }
}

module.exports = VariantBuilder;
