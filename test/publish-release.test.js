const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveContextFromEnv } = require('../scripts/publish-release');

test('resolves publish context from environment', () => {
  const context = resolveContextFromEnv({
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_REF: 'refs/tags/v1.0.0',
    GITHUB_TOKEN: 'token',
    PROJECT_WORKSPACE: '/tmp/workspace'
  });

  assert.equal(context.owner, 'owner');
  assert.equal(context.repo, 'repo');
  assert.equal(context.ref, 'refs/tags/v1.0.0');
  assert.equal(context.releaseDir, path.join('/tmp/workspace', 'releases'));
});
