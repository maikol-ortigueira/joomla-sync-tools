const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  collectExtensionDirs,
  collectPackageDirs
} = require('../lib/extension-discovery');

function createProjectConfig(rootDir) {
  return {
    components: { enabled: true, srcDir: path.join(rootDir, 'components', 'com_example'), selection: ['com_example'] },
    modules: {
      site: { enabled: true, srcDir: path.join(rootDir, 'modules', 'site'), selection: ['mod_included'] },
      admin: { enabled: true, srcDir: path.join(rootDir, 'modules', 'admin'), selection: [] }
    },
    plugins: {
      enabled: true,
      srcDir: path.join(rootDir, 'plugins'),
      selection: { system: ['included'] }
    },
    templates: {
      site: { enabled: false, srcDir: path.join(rootDir, 'templates', 'site'), selection: [] },
      admin: { enabled: false, srcDir: path.join(rootDir, 'templates', 'admin'), selection: [] }
    },
    libraries: { enabled: false, srcDir: path.join(rootDir, 'libraries'), selection: [] },
    packages: { enabled: true, srcDir: path.join(rootDir, 'packages'), selection: ['pkg_one', 'pkg_two'] }
  };
}

test('discovers selected extension and package directories', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'extension-discovery-'));
  try {
    const dirs = [
      path.join(workspace, 'components', 'com_example'),
      path.join(workspace, 'modules', 'site', 'mod_included'),
      path.join(workspace, 'modules', 'site', 'mod_excluded'),
      path.join(workspace, 'plugins', 'system', 'included'),
      path.join(workspace, 'plugins', 'system', 'excluded'),
      path.join(workspace, 'packages', 'pkg_one'),
      path.join(workspace, 'packages', 'pkg_two'),
      path.join(workspace, 'packages', 'pkg_other')
    ];
    dirs.forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

    const config = createProjectConfig(workspace);
    const extensionDirs = collectExtensionDirs(config);
    const packageDirs = collectPackageDirs(config);

    assert.ok(extensionDirs.includes(path.join(workspace, 'components', 'com_example')));
    assert.ok(extensionDirs.includes(path.join(workspace, 'modules', 'site', 'mod_included')));
    assert.ok(extensionDirs.includes(path.join(workspace, 'plugins', 'system', 'included')));
    assert.ok(!extensionDirs.some((entry) => entry.includes('excluded')));

    assert.deepEqual(
      packageDirs.sort(),
      [
        path.join(workspace, 'packages', 'pkg_one'),
        path.join(workspace, 'packages', 'pkg_two')
      ].sort()
    );
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
