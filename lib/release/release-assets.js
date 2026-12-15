const fs = require('fs');
const path = require('path');

function findReleaseAssets(releaseDir) {
  const assets = [];

  if (!fs.existsSync(releaseDir)) {
    return assets;
  }

  const scanDir = (dir, basePath = '') => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      return;
    }

    entries.forEach((entry) => {
      const fullPath = path.join(dir, entry.name);
      const relativePath = basePath ? `${basePath}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        scanDir(fullPath, relativePath);
        return;
      }

      if (!entry.name.endsWith('.zip')) {
        return;
      }

      assets.push({
        path: fullPath,
        name: relativePath,
        size: fs.statSync(fullPath).size
      });
    });
  };

  scanDir(releaseDir);
  return assets;
}

function getExtensionType(filename) {
  if (filename.startsWith('components/')) return 'components';
  if (filename.startsWith('modules/')) return 'modules';
  if (filename.startsWith('plugins/')) return 'plugins';
  if (filename.startsWith('packages/')) return 'packages';
  if (filename.startsWith('libraries/')) return 'libraries';
  if (filename.startsWith('templates/')) return 'templates';
  return 'other';
}

function parseExtensionInfo(assets = []) {
  const extensions = [];
  const seen = new Set();

  assets.forEach((asset) => {
    const fileName = path.basename(asset.name);
    const match = fileName.match(/^(.+)\.v(.+)\.zip$/i);
    if (!match) {
      return;
    }

    const [, name, version] = match;
    const key = `${asset.name}:${version}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);

    extensions.push({
      name,
      version,
      type: getExtensionType(asset.name),
      path: asset.name
    });
  });

  return extensions;
}

module.exports = {
  findReleaseAssets,
  getExtensionType,
  parseExtensionInfo
};
