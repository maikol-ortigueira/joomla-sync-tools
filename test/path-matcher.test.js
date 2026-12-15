const assert = require('node:assert/strict');
const test = require('node:test');
const Packager = require('../lib/packager');
const {
  shouldMatchPathPattern,
  shouldMatchAnyPathPattern
} = require('../lib/path-matcher');

function createLogger() {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
    success() {}
  };
}

test('matches plain patterns against path segments', () => {
  assert.equal(shouldMatchPathPattern('project/node_modules/lib/index.js', 'node_modules'), true);
  assert.equal(shouldMatchPathPattern('project/src/index.js', 'node_modules'), false);
});

test('matches wildcard and recursive patterns', () => {
  assert.equal(shouldMatchPathPattern('project/logs/app.log', '*.log'), true);
  assert.equal(shouldMatchPathPattern('project/plugins/system/sample/file.php', 'plugins/**'), true);
  assert.equal(shouldMatchPathPattern('project/components/com_example/site/model.php', 'plugins/**'), false);
});

test('uses the same matcher in packager exclusions', () => {
  const packager = new Packager(createLogger());
  const patterns = ['node_modules', '*.log', 'plugins/**'];
  const file = 'project/plugins/system/sample/app.log';

  assert.equal(shouldMatchAnyPathPattern(file, patterns), true);
  assert.equal(packager.shouldExclude(file, patterns), true);
});
