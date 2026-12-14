const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const ConfigLoader = require('../lib/config-loader');

function withWorkspace(callback) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'config-loader-'));
  const joomlaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'joomla-root-'));
  const previous = {
    PROJECT_PATH: process.env.PROJECT_PATH,
    JOOMLA_ROOT: process.env.JOOMLA_ROOT
  };
  process.env.PROJECT_PATH = workspace;
  process.env.JOOMLA_ROOT = joomlaRoot;
  try {
    return callback({ workspace, joomlaRoot });
  } finally {
    process.env.PROJECT_PATH = previous.PROJECT_PATH;
    process.env.JOOMLA_ROOT = previous.JOOMLA_ROOT;
    fs.rmSync(workspace, { recursive: true });
    fs.rmSync(joomlaRoot, { recursive: true });
  }
}

test('loads project config from extensions-config.json', () => {
  withWorkspace(({ workspace }) => {
    fs.mkdirSync(path.join(workspace, 'joomla_extensions', 'components', 'example'), { recursive: true });
    fs.writeFileSync(
      path.join(workspace, 'extensions-config.json'),
      JSON.stringify({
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
      }, null, 2)
    );

    const config = new ConfigLoader(workspace);
    assert.equal(config.projectConfig.projectName, 'example');
    assert.equal(config.projectConfig.extensionsRoot, 'joomla_extensions');
    assert.equal(
      config.projectConfig.components.srcDir,
      path.join(workspace, 'joomla_extensions', 'components', 'example')
    );
    assert.equal(
      config.projectConfig.packages.srcDir,
      path.join(workspace, 'joomla_extensions', 'packages')
    );
  });
});

test('filters sync mappings using named extension selections', () => {
  withWorkspace(({ workspace }) => {
    const root = path.join(workspace, 'joomla_extensions');
    for (const moduleName of ['included', 'excluded']) {
      const modulePath = path.join(root, 'modules', 'site', moduleName);
      fs.mkdirSync(modulePath, { recursive: true });
      fs.writeFileSync(path.join(modulePath, `${moduleName}.php`), '<?php');
    }
    for (const plugin of ['included', 'excluded']) {
      const pluginPath = path.join(root, 'plugins', 'system', plugin);
      fs.mkdirSync(pluginPath, { recursive: true });
      fs.writeFileSync(path.join(pluginPath, `${plugin}.php`), '<?php');
    }
    fs.writeFileSync(path.join(workspace, 'extensions-config.json'), JSON.stringify({
      extensionsRoot: 'joomla_extensions',
      paths: {
        modulesSiteDir: 'modules/site',
        pluginsDir: 'plugins'
      },
      enabled: {
        modules: {
          site: ['included'],
          admin: []
        },
        plugins: {
          system: ['included']
        }
      }
    }, null, 2));

    const mappings = new ConfigLoader(workspace).getMappings();
    assert.ok(mappings.some((mapping) => mapping.src.includes(path.join('modules', 'site', 'included'))));
    assert.ok(mappings.some((mapping) => mapping.src.includes(path.join('plugins', 'system', 'included'))));
    assert.ok(!mappings.some((mapping) => mapping.src.includes('excluded')));
  });
});
