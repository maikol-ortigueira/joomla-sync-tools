const assert = require('node:assert/strict');
const test = require('node:test');
const ManifestUpdater = require('../lib/manifest-updater');

function createLogger() {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
    success() {}
  };
}

test('syncs package manifest files with generated extension zips', () => {
  const updater = new ManifestUpdater(createLogger());
  const xml = `<?xml version="1.0"?>
<extension type="package">
  <files>
    <file type="component" id="com_old">com_old.zip</file>
  </files>
</extension>`;
  const entries = updater.buildManifestEntriesFromPackages([
    {
      success: true,
      path: '/tmp/releases/components/com_example.v1.2.3.zip',
      extensionInfo: { type: 'component' }
    },
    {
      success: true,
      path: '/tmp/releases/plugins/plg_system_sample.v1.2.3.zip',
      extensionInfo: { type: 'plugin', group: 'system' }
    },
    {
      success: true,
      path: '/tmp/releases/modules/site/mod_sample.v1.2.3.zip',
      extensionInfo: { type: 'module', context: 'site' }
    }
  ]);
  const result = updater.syncPackageManifestEntries(xml, entries);

  assert.equal(result.success, true);
  assert.match(result.updatedXml, /<file type="component" id="com_example">com_example\.zip<\/file>/);
  assert.match(result.updatedXml, /<file type="plugin" id="plg_system_sample" group="system">plg_system_sample\.zip<\/file>/);
  assert.match(result.updatedXml, /<file type="module" id="mod_sample" client="site">mod_sample\.zip<\/file>/);
  assert.doesNotMatch(result.updatedXml, /com_old\.zip/);
});
