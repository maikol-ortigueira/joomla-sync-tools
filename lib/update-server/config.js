const path = require('path');
const fs = require('fs');

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function createConfig(env = process.env) {
  const githubAppPrivateKey = env.GITHUB_APP_PRIVATE_KEY
    || (env.GITHUB_APP_PRIVATE_KEY_PATH
      ? fs.readFileSync(path.resolve(env.GITHUB_APP_PRIVATE_KEY_PATH), 'utf8')
      : '');

  return {
    host: env.HOST || '0.0.0.0',
    port: Number.parseInt(env.PORT || '3000', 10),
    databaseUrl: requiredFrom(env, 'DATABASE_URL'),
    serviceApiToken: requiredFrom(env, 'SERVICE_API_TOKEN'),
    hashPepper: requiredFrom(env, 'DOWNLOAD_KEY_HASH_PEPPER'),
    publicBaseUrl: (env.PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
    github: {
      appId: env.GITHUB_APP_ID || '',
      installationId: env.GITHUB_APP_INSTALLATION_ID || '',
      privateKey: githubAppPrivateKey,
      token: env.GITHUB_TOKEN || ''
    },
    externalAssetAuth: createExternalAssetAuth(env)
  };
}

function createExternalAssetAuth(env) {
  const rules = [];
  if (env.GITLAB_TOKEN) {
    const type = (env.GITLAB_TOKEN_TYPE || 'private').trim().toLowerCase();
    const headers = {};
    if (type === 'job') {
      headers['JOB-TOKEN'] = env.GITLAB_TOKEN;
    } else if (type === 'bearer') {
      headers.Authorization = `Bearer ${env.GITLAB_TOKEN}`;
    } else {
      headers['PRIVATE-TOKEN'] = env.GITLAB_TOKEN;
    }
    rules.push({
      provider: 'gitlab',
      host: hostFromUrl(env.GITLAB_SERVER_URL || env.CI_SERVER_URL || ''),
      headers
    });
  }
  if (env.GITEA_TOKEN) {
    rules.push({
      provider: 'gitea',
      host: hostFromUrl(env.GITEA_SERVER_URL || env.GITHUB_SERVER_URL || ''),
      headers: {
        Authorization: `token ${env.GITEA_TOKEN}`
      }
    });
  }
  if (env.CUSTOM_STORAGE_TOKEN) {
    rules.push({
      provider: 'custom-storage',
      host: hostFromUrl(env.CUSTOM_STORAGE_PUBLIC_BASE_URL || ''),
      headers: {
        Authorization: `Bearer ${env.CUSTOM_STORAGE_TOKEN}`
      }
    });
  }
  return rules;
}

function hostFromUrl(value) {
  if (!value) {
    return '';
  }
  try {
    return new URL(value).host;
  } catch {
    return '';
  }
}

function requiredFrom(env, name) {
  if (!env[name]) {
    throw new Error(`${name} is required`);
  }
  return env[name];
}

module.exports = { createConfig };
