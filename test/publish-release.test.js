const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {
  resolveContextFromEnv,
  detectReleaseProvider,
  createPublisher
} = require('../scripts/publish-release');
const GitHubPublisher = require('../lib/release/publishers/github');
const GitLabPublisher = require('../lib/release/publishers/gitlab');
const GiteaPublisher = require('../lib/release/publishers/gitea');
const CustomStoragePublisher = require('../lib/release/publishers/custom-storage');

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
  assert.equal(context.releaseProvider, 'github');
});

test('detects provider from explicit env and CI defaults', () => {
  assert.equal(detectReleaseProvider({ RELEASE_PROVIDER: 'gitlab' }), 'gitlab');
  assert.equal(detectReleaseProvider({ GITLAB_CI: 'true' }), 'gitlab');
  assert.equal(detectReleaseProvider({ GITEA_ACTIONS: 'true' }), 'gitea');
  assert.equal(detectReleaseProvider({ GITEA_SERVER_URL: 'https://gitea.local' }), 'gitea');
  assert.equal(detectReleaseProvider({
    CUSTOM_STORAGE_UPLOAD_BASE_URL: 'https://uploads.example.com/releases',
    CUSTOM_STORAGE_PUBLIC_BASE_URL: 'https://downloads.example.com/releases'
  }), 'custom');
  assert.equal(detectReleaseProvider({}), 'github');
});

test('creates provider-specific publisher instances', () => {
  const gitHubContext = resolveContextFromEnv({
    RELEASE_PROVIDER: 'github',
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_REF: 'refs/tags/v1.0.0',
    GITHUB_TOKEN: 'token'
  });
  const gitHubResult = createPublisher(gitHubContext);
  assert.equal(gitHubResult.provider, 'github');
  assert.ok(gitHubResult.publisher instanceof GitHubPublisher);

  const gitLabContext = resolveContextFromEnv({
    RELEASE_PROVIDER: 'gitlab',
    CI_API_V4_URL: 'https://gitlab.example/api/v4',
    CI_PROJECT_ID: '123',
    CI_COMMIT_TAG: 'v1.0.0',
    GITLAB_TOKEN: 'token'
  });
  const gitLabResult = createPublisher(gitLabContext);
  assert.equal(gitLabResult.provider, 'gitlab');
  assert.ok(gitLabResult.publisher instanceof GitLabPublisher);

  const giteaContext = resolveContextFromEnv({
    RELEASE_PROVIDER: 'gitea',
    GITEA_SERVER_URL: 'https://gitea.example',
    GITEA_REPOSITORY: 'owner/repo',
    GITEA_REF: 'refs/tags/v1.0.0',
    GITEA_TOKEN: 'token'
  });
  const giteaResult = createPublisher(giteaContext);
  assert.equal(giteaResult.provider, 'gitea');
  assert.ok(giteaResult.publisher instanceof GiteaPublisher);

  const customContext = resolveContextFromEnv({
    RELEASE_PROVIDER: 'custom',
    CUSTOM_STORAGE_UPLOAD_BASE_URL: 'https://uploads.example.com/releases',
    CUSTOM_STORAGE_PUBLIC_BASE_URL: 'https://downloads.example.com/releases',
    CUSTOM_STORAGE_TAG: 'v1.0.0'
  });
  const customResult = createPublisher(customContext);
  assert.equal(customResult.provider, 'custom-storage');
  assert.ok(customResult.publisher instanceof CustomStoragePublisher);
});

test('throws for unsupported release provider', () => {
  const context = resolveContextFromEnv({
    RELEASE_PROVIDER: 'bitbucket'
  });

  assert.throws(
    () => createPublisher(context),
    /RELEASE_PROVIDER no soportado/
  );
});
