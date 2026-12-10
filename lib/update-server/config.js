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
    }
  };
}

function requiredFrom(env, name) {
  if (!env[name]) {
    throw new Error(`${name} is required`);
  }
  return env[name];
}

module.exports = { createConfig };
