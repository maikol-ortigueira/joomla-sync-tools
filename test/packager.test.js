const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execSync } = require('node:child_process');
const Packager = require('../lib/packager');

function createLogger() {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
    success() {}
  };
}

test('native packaging excludes changelog.md and release-config.json', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'packager-native-'));
  try {
    const sourceDir = path.join(workspace, 'packages', 'example-extension');
    const outputDir = path.join(workspace, 'releases');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });

    fs.writeFileSync(path.join(sourceDir, 'pkg_example-extension.xml'), '<extension><version>1.0.0</version></extension>');
    fs.writeFileSync(path.join(sourceDir, 'keep.txt'), 'keep');
    fs.writeFileSync(path.join(sourceDir, 'changelog.md'), 'do not package');
    fs.writeFileSync(path.join(sourceDir, 'release-config.json'), '{"ok":true}');

    const packager = new Packager(createLogger());
    const result = await packager.packageExtensionNative(
      sourceDir,
      outputDir,
      'example-extension',
      { excludePatterns: ['changelog.md', 'release-config.json'] },
      { prefix: 'pkg_' }
    );

    assert.equal(result.success, true);
    const zipListing = execSync(`unzip -l "${result.path}"`, { encoding: 'utf8' });
    assert.match(zipListing, /keep\.txt/);
    assert.doesNotMatch(zipListing, /changelog\.md/);
    assert.doesNotMatch(zipListing, /release-config\.json/);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('native packaging does not include empty excluded directories', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'packager-native-dirs-'));
  try {
    const sourceDir = path.join(workspace, 'components', 'com_example');
    const outputDir = path.join(workspace, 'releases');
    fs.mkdirSync(path.join(sourceDir, 'docs'), { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'site'), { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });

    fs.writeFileSync(path.join(sourceDir, 'com_example.xml'), '<extension><version>1.0.0</version></extension>');
    fs.writeFileSync(path.join(sourceDir, 'docs', 'guide.md'), '# docs');
    fs.writeFileSync(path.join(sourceDir, 'site', 'controller.php'), '<?php');

    const packager = new Packager(createLogger());
    const result = await packager.packageExtensionNative(
      sourceDir,
      outputDir,
      'example',
      { excludePatterns: ['docs', 'docs/**'] },
      { prefix: 'com_' }
    );

    assert.equal(result.success, true);
    const zipListing = execSync(`unzip -l "${result.path}"`, { encoding: 'utf8' });
    assert.match(zipListing, /site\/controller\.php/);
    assert.doesNotMatch(zipListing, /docs\/guide\.md/);
    assert.doesNotMatch(zipListing, /\sdocs\/\s*$/m);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('exclude matcher recognizes file names and directory globs', () => {
  const packager = new Packager(createLogger());
  const patterns = ['changelog.md', 'node_modules/**', '*.log'];

  assert.equal(packager.shouldExclude('pkg/changelog.md', patterns), true);
  assert.equal(packager.shouldExclude('pkg/node_modules/library/index.js', patterns), true);
  assert.equal(packager.shouldExclude('pkg/logs/app.log', patterns), true);
  assert.equal(packager.shouldExclude('pkg/src/index.js', patterns), false);
});

test('resolves version from extensions-config.json', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'packager-version-'));
  try {
    fs.writeFileSync(
      path.join(workspace, 'extensions-config.json'),
      JSON.stringify({ version: '2.5.0' }, null, 2)
    );
    const packager = new Packager(createLogger());
    assert.equal(packager.resolveVersion(workspace), '2.5.0');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
