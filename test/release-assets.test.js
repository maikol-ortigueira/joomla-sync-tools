const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  findReleaseAssets,
  getExtensionType,
  parseExtensionInfo
} = require('../lib/release/release-assets');

test('finds release assets recursively and normalizes relative names', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-assets-'));
  try {
    fs.mkdirSync(path.join(root, 'components'), { recursive: true });
    fs.mkdirSync(path.join(root, 'plugins', 'system'), { recursive: true });
    fs.writeFileSync(path.join(root, 'components', 'com_demo.v1.0.0.zip'), '');
    fs.writeFileSync(path.join(root, 'plugins', 'system', 'plg_system_demo.v1.0.0.zip'), '');
    fs.writeFileSync(path.join(root, 'README.txt'), 'ignore');

    const assets = findReleaseAssets(root);
    assert.equal(assets.length, 2);
    const names = assets.map((asset) => asset.name).sort();
    assert.deepEqual(names, [
      'components/com_demo.v1.0.0.zip',
      'plugins/system/plg_system_demo.v1.0.0.zip'
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detects extension type and parses basic extension info', () => {
  assert.equal(getExtensionType('modules/site/mod_demo.v1.0.0.zip'), 'modules');
  assert.equal(getExtensionType('unknown/demo.v1.0.0.zip'), 'other');

  const parsed = parseExtensionInfo([
    { name: 'components/com_demo.v1.0.0.zip' },
    { name: 'plugins/system/plg_system_demo.v1.1.0.zip' }
  ]);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed.map((entry) => entry.type), ['components', 'plugins']);
});
