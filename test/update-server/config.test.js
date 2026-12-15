const assert = require('node:assert/strict');
const test = require('node:test');
const { createConfig } = require('../../lib/update-server/config');

function createBaseEnv() {
  return {
    DATABASE_URL: 'postgres://example:test@localhost:5432/updates',
    SERVICE_API_TOKEN: 'service-token',
    DOWNLOAD_KEY_HASH_PEPPER: 'pepper',
    PUBLIC_BASE_URL: 'https://updates.example.com'
  };
}

test('createConfig adds GitLab external auth headers', () => {
  const config = createConfig({
    ...createBaseEnv(),
    GITLAB_SERVER_URL: 'https://gitlab.example.com',
    GITLAB_TOKEN: 'gitlab-token'
  });

  assert.deepEqual(config.externalAssetAuth, [{
    provider: 'gitlab',
    host: 'gitlab.example.com',
    headers: {
      'PRIVATE-TOKEN': 'gitlab-token'
    }
  }]);
});

test('createConfig supports custom token types for GitLab external auth', () => {
  const jobConfig = createConfig({
    ...createBaseEnv(),
    CI_SERVER_URL: 'https://gitlab.example.com',
    GITLAB_TOKEN: 'job-token',
    GITLAB_TOKEN_TYPE: 'job'
  });
  assert.equal(jobConfig.externalAssetAuth[0].headers['JOB-TOKEN'], 'job-token');

  const bearerConfig = createConfig({
    ...createBaseEnv(),
    CI_SERVER_URL: 'https://gitlab.example.com',
    GITLAB_TOKEN: 'bearer-token',
    GITLAB_TOKEN_TYPE: 'bearer'
  });
  assert.equal(bearerConfig.externalAssetAuth[0].headers.Authorization, 'Bearer bearer-token');
});
