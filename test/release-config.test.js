const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  loadReleaseConfig,
  resolveReleaseConfigPath
} = require('../lib/update-server/release-config');

function withWorkspace(callback) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-config-'));
  try {
    return callback(workspace);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
}

test('loads extension release config from package folder', () => {
  withWorkspace((workspace) => {
    const extensionPath = path.join(workspace, 'packages', 'example-extension');
    fs.mkdirSync(extensionPath, { recursive: true });
    const filePath = path.join(extensionPath, 'release-config.json');
    fs.writeFileSync(filePath, JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com/',
        extensionSlug: 'example-extension',
        extensionElement: 'pkg_example',
        extensionType: 'package'
      },
      release: {
        version: '1.2.3',
        joomlaVersions: ['4', '5', '6'],
        phpMinimum: '8.1',
        includeDescription: false,
        infoUrl: {
          template: 'https://example.com/releases/{tag}',
          title: 'Release notes'
        }
      }
    }, null, 2));

    const loaded = loadReleaseConfig({
      workspace,
      extensionSlug: 'example-extension',
      extensionType: 'package'
    });

    assert.equal(loaded.filePath, filePath);
    assert.equal(loaded.config.updateServer.url, 'https://updates.example.com');
    assert.equal(loaded.config.updateServer.extensionElement, 'pkg_example');
    assert.equal(loaded.config.release.version, '1.2.3');
    assert.deepEqual(loaded.config.release.joomlaVersions, ['4', '5', '6']);
    assert.equal(loaded.config.release.includeDescription, false);
    assert.equal(
      loaded.config.release.infoUrlTemplate,
      'https://example.com/releases/{tag}'
    );
  });
});

test('supports explicit config override and rejects missing files', () => {
  withWorkspace((workspace) => {
    const filePath = path.join(workspace, 'custom-config.json');
    fs.writeFileSync(filePath, JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example-extension',
        extensionType: 'package'
      }
    }));

    assert.equal(resolveReleaseConfigPath({
      workspace,
      override: 'custom-config.json'
    }), filePath);
    assert.throws(() => resolveReleaseConfigPath({
      workspace,
      override: 'missing.json'
    }), /does not exist/);
  });
});

test('fails on ambiguity, malformed config, and sensitive keys', () => {
  withWorkspace((workspace) => {
    const packagePath = path.join(workspace, 'packages', 'example-extension');
    const componentPath = path.join(workspace, 'components', 'example-extension');
    fs.mkdirSync(packagePath, { recursive: true });
    fs.mkdirSync(componentPath, { recursive: true });
    fs.writeFileSync(path.join(packagePath, 'release-config.json'), '{}');
    fs.writeFileSync(path.join(componentPath, 'release-config.json'), '{}');

    assert.throws(() => resolveReleaseConfigPath({ workspace }), /Multiple release-config/);

    const malformedPath = path.join(workspace, 'release-config.json');
    fs.writeFileSync(malformedPath, '{invalid');
    assert.throws(() => loadReleaseConfig({ workspace, override: malformedPath }), /invalid JSON/);

    fs.writeFileSync(malformedPath, JSON.stringify({
      release: {
        includeDescription: 'false'
      }
    }));
    assert.throws(() => loadReleaseConfig({ workspace, override: malformedPath }), /must be a boolean/);

    fs.writeFileSync(malformedPath, JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example-extension',
        extensionType: 'package',
        apiToken: 'not-allowed'
      }
    }));
    assert.throws(() => loadReleaseConfig({ workspace, override: malformedPath }), /sensitive key/);
  });
});

test('discovers release-config files inside extensionsRoot from extensions-config.json', () => {
  withWorkspace((workspace) => {
    const extensionsRoot = path.join(workspace, 'joomla_extensions');
    const packagePath = path.join(extensionsRoot, 'packages', 'example-extension');
    fs.mkdirSync(packagePath, { recursive: true });
    fs.writeFileSync(
      path.join(workspace, 'extensions-config.json'),
      JSON.stringify({
        projectName: 'example',
        extensionsRoot: 'joomla_extensions',
        paths: { packagesDir: 'packages' },
        enabled: { packages: true }
      }, null, 2)
    );
    const releaseConfigPath = path.join(packagePath, 'release-config.json');
    fs.writeFileSync(releaseConfigPath, JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example-extension',
        extensionType: 'package'
      }
    }));

    const resolved = resolveReleaseConfigPath({
      workspace,
      extensionSlug: 'example-extension',
      extensionType: 'package'
    });

    assert.equal(resolved, releaseConfigPath);
  });
});
