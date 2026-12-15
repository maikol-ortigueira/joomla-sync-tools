const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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

test('selects latest semantic version deterministically', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-updater-semver-'));
  try {
    const updater = new ManifestUpdater(createLogger());
    const releasesDir = path.join(workspace, 'releases');
    fs.mkdirSync(releasesDir, { recursive: true });

    const zipPaths = [
      path.join(releasesDir, 'com_example.v1.2.0.zip'),
      path.join(releasesDir, 'com_example.v1.10.0-rc.1.zip'),
      path.join(releasesDir, 'com_example.v1.10.0.zip')
    ];
    zipPaths.forEach((zipPath) => fs.writeFileSync(zipPath, 'zip'));

    const candidates = updater.findMatchingZipCandidates(releasesDir, 'com_example');
    const selected = updater.selectPreferredZip(candidates);

    assert.ok(selected);
    assert.equal(path.basename(selected.path), 'com_example.v1.10.0.zip');
    assert.match(selected.reason, /semantic version/);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('falls back to latest mtime when semantic versions are unavailable', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-updater-mtime-'));
  try {
    const updater = new ManifestUpdater(createLogger());
    const oldZip = path.join(workspace, 'pkg_example-old.zip');
    const newZip = path.join(workspace, 'pkg_example-new.zip');
    fs.writeFileSync(oldZip, 'zip');
    fs.writeFileSync(newZip, 'zip');

    const oldDate = new Date(Date.now() - 10_000);
    const newDate = new Date(Date.now() - 1_000);
    fs.utimesSync(oldZip, oldDate, oldDate);
    fs.utimesSync(newZip, newDate, newDate);

    const selected = updater.selectPreferredZip([oldZip, newZip]);

    assert.ok(selected);
    assert.equal(selected.path, newZip);
    assert.equal(selected.reason, 'latest modification time');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
