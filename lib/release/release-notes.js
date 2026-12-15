const { parseExtensionInfo, getExtensionType } = require('./release-assets');

function formatTypeName(type) {
  const names = {
    components: 'Components',
    modules: 'Modules',
    plugins: 'Plugins',
    packages: 'Packages',
    libraries: 'Libraries',
    templates: 'Templates',
    other: 'Other'
  };
  return names[type] || type;
}

function formatExtensionName(name) {
  return name
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function generateReleaseNotes({ tag, assets = [], releasedOn = new Date() }) {
  const releaseDate = releasedOn.toISOString().split('T')[0];
  const extensionInfo = parseExtensionInfo(assets);

  const notes = [
    `# Release ${tag}`,
    '',
    `Released on ${releaseDate}`,
    '',
    '## Included Extensions',
    ''
  ];

  extensionInfo.forEach((ext) => {
    notes.push(`- **${formatExtensionName(ext.name)}** (${ext.type}) v${ext.version}`);
  });

  if (assets.length > 0) {
    notes.push('');
    notes.push('## Available Downloads');
    notes.push('');

    const byType = {};
    assets.forEach((asset) => {
      const type = getExtensionType(asset.name);
      if (!byType[type]) {
        byType[type] = [];
      }
      byType[type].push(asset);
    });

    Object.keys(byType).sort().forEach((type) => {
      notes.push(`### ${formatTypeName(type)}`);
      notes.push('');
      byType[type].forEach((asset) => {
        const sizeKb = (asset.size / 1024).toFixed(2);
        notes.push(`- ${asset.name} (${sizeKb} KB)`);
      });
      notes.push('');
    });
  }

  return notes.join('\n');
}

module.exports = {
  generateReleaseNotes,
  formatTypeName,
  formatExtensionName
};
