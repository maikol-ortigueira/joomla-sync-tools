const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  loadExtensionsConfig,
  getReleaseConfigSearchRoots
} = require('../lib/extensions-config');

function withWorkspace(callback) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'extensions-config-'));
  try {
    return callback(workspace);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
}

test('loads extensions-config.json with defaults', () => {
  withWorkspace((workspace) => {
    const filePath = path.join(workspace, 'extensions-config.json');
    fs.writeFileSync(filePath, JSON.stringify({
      projectName: 'example',
      extensionsRoot: 'joomla_extensions',
      paths: {
        componentsDir: 'components/example',
        packagesDir: 'packages'
      },
      enabled: {
        components: true,
        packages: true
      }
    }, null, 2));

    const loaded = loadExtensionsConfig(workspace);
    assert.equal(loaded.filePath, filePath);
    assert.equal(loaded.config.extensionsRoot, 'joomla_extensions');
    assert.equal(loaded.config.paths.componentsDir, 'components/example');
    assert.equal(loaded.config.paths.pluginsDir, 'plugins');
    assert.equal(loaded.config.enabled.components, true);
    assert.equal(loaded.config.enabled.modules.admin, false);
  });
});

test('supports named extension selections', () => {
  withWorkspace((workspace) => {
    fs.writeFileSync(path.join(workspace, 'extensions-config.json'), JSON.stringify({
      enabled: {
        modules: {
          site: ['mod_history'],
          admin: []
        },
        plugins: {
          system: ['cache'],
          user: ['profile']
        },
        packages: []
      }
    }, null, 2));

    const { config } = loadExtensionsConfig(workspace);
    assert.deepEqual(config.enabled.modules.site, ['mod_history']);
    assert.deepEqual(config.enabled.plugins, {
      system: ['cache'],
      user: ['profile']
    });
    assert.deepEqual(config.enabled.packages, []);
  });
});

test('rejects absolute paths and invalid booleans', () => {
  withWorkspace((workspace) => {
    const filePath = path.join(workspace, 'extensions-config.json');
    fs.writeFileSync(filePath, JSON.stringify({
      extensionsRoot: '/abs/path'
    }));
    assert.throws(() => loadExtensionsConfig(workspace), /must be a relative path/);

    fs.writeFileSync(filePath, JSON.stringify({
      enabled: {
        plugins: 'yes'
      }
    }));
    assert.throws(() => loadExtensionsConfig(workspace), /must be an object keyed by plugin group/);
  });
});

test('exposes release-config search roots from configured directories', () => {
  withWorkspace((workspace) => {
    fs.writeFileSync(path.join(workspace, 'extensions-config.json'), JSON.stringify({
      extensionsRoot: 'joomla_extensions',
      paths: {
        packagesDir: 'packages',
        pluginsDir: 'plugins'
      },
      enabled: {
        packages: true,
        plugins: {
          system: ['sample']
        }
      }
    }, null, 2));
    const roots = getReleaseConfigSearchRoots(workspace);
    assert.ok(roots.includes(path.join(workspace, 'joomla_extensions', 'packages')));
    assert.ok(roots.includes(path.join(workspace, 'joomla_extensions', 'plugins', 'system', 'sample')));
    assert.ok(!roots.includes(path.join(workspace, 'joomla_extensions')));
  });
});
