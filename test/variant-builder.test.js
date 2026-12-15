const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const VariantBuilder = require('../lib/variant-builder');

function createLogger() {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
    success() {}
  };
}

test('builds variant staging with ordered layer overrides', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'variant-builder-'));
  try {
    const sourceRoot = path.join(workspace, 'source');
    const stagingRoot = path.join(workspace, 'staging');
    fs.mkdirSync(path.join(sourceRoot, 'src', 'shared'), { recursive: true });
    fs.mkdirSync(path.join(sourceRoot, 'src', 'free'), { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, 'src', 'shared', 'Feature.php'), 'shared');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'free', 'Feature.php'), 'free');
    fs.writeFileSync(path.join(sourceRoot, 'README.md'), 'root');

    const builder = new VariantBuilder(createLogger());
    builder.buildVariant({
      sourceRoot,
      stagingRoot,
      layers: [
        { from: 'src/shared', to: 'src' },
        { from: 'src/free', to: 'src' }
      ]
    });

    assert.equal(fs.readFileSync(path.join(stagingRoot, 'src', 'Feature.php'), 'utf8'), 'free');
    assert.equal(fs.readFileSync(path.join(stagingRoot, 'README.md'), 'utf8'), 'root');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('removes excluded patterns from staging', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'variant-builder-exclude-'));
  try {
    const sourceRoot = path.join(workspace, 'source');
    const stagingRoot = path.join(workspace, 'staging');
    fs.mkdirSync(path.join(sourceRoot, 'src', 'pro'), { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, 'src', 'pro', 'Feature.pro.php'), 'pro');
    fs.writeFileSync(path.join(sourceRoot, 'src', 'Feature.php'), 'base');

    const builder = new VariantBuilder(createLogger());
    builder.buildVariant({
      sourceRoot,
      stagingRoot,
      layers: [],
      excludePatterns: ['src/pro/**', '**/*.pro.php']
    });

    assert.equal(fs.existsSync(path.join(stagingRoot, 'src', 'pro')), false);
    assert.equal(fs.existsSync(path.join(stagingRoot, 'src', 'Feature.php')), true);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
