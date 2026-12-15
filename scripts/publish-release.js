#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const GitHubPublisher = require('../lib/release/publishers/github');
const GitLabPublisher = require('../lib/release/publishers/gitlab');
const GiteaPublisher = require('../lib/release/publishers/gitea');
const CustomStoragePublisher = require('../lib/release/publishers/custom-storage');
const { findReleaseAssets } = require('../lib/release/release-assets');
const { generateReleaseNotes } = require('../lib/release/release-notes');
const { buildPublishedArtifacts, writePublishedArtifacts } = require('../lib/release/published-artifacts');

function resolveContextFromEnv(env = process.env) {
  const [owner = '', repo = ''] = (env.GITHUB_REPOSITORY || env.GITEA_REPOSITORY || '').split('/');
  const workspaceDir = env.GITHUB_WORKSPACE || process.cwd();
  const projectWorkspace = env.PROJECT_WORKSPACE || workspaceDir;
  const releaseDir = path.join(projectWorkspace, 'releases');
  const giteaServer = env.GITEA_SERVER_URL || env.GITHUB_SERVER_URL || '';
  const giteaApiBaseUrl = giteaServer ? `${giteaServer.replace(/\/+$/, '')}/api/v1` : '';

  return {
    releaseProvider: detectReleaseProvider(env),
    owner,
    repo,
    token: env.GITHUB_TOKEN || '',
    ref: env.GITHUB_REF || '',
    releaseDir,
    github: {
      owner,
      repo,
      token: env.GITHUB_TOKEN || '',
      ref: env.GITHUB_REF || ''
    },
    gitlab: {
      apiBaseUrl: env.CI_API_V4_URL || '',
      projectId: env.CI_PROJECT_ID || '',
      token: env.GITLAB_TOKEN || env.CI_JOB_TOKEN || '',
      ref: env.CI_COMMIT_TAG || env.GITHUB_REF || '',
      tokenType: env.GITLAB_TOKEN ? 'private' : 'job',
      serverUrl: env.CI_SERVER_URL || ''
    },
    gitea: {
      apiBaseUrl: giteaApiBaseUrl,
      owner,
      repo,
      token: env.GITEA_TOKEN || '',
      ref: env.GITEA_REF || env.GITHUB_REF || ''
    },
    customStorage: {
      uploadBaseUrl: env.CUSTOM_STORAGE_UPLOAD_BASE_URL || '',
      publicBaseUrl: env.CUSTOM_STORAGE_PUBLIC_BASE_URL || '',
      token: env.CUSTOM_STORAGE_TOKEN || '',
      ref: env.CUSTOM_STORAGE_TAG || env.CI_COMMIT_TAG || env.GITEA_REF || env.GITHUB_REF || ''
    }
  };
}

function detectReleaseProvider(env = process.env) {
  const explicit = (env.RELEASE_PROVIDER || '').trim().toLowerCase();
  if (explicit) {
    return explicit;
  }
  if (env.GITLAB_CI === 'true') {
    return 'gitlab';
  }
  if (env.GITEA_ACTIONS === 'true' || env.GITEA_SERVER_URL) {
    return 'gitea';
  }
  if (env.CUSTOM_STORAGE_UPLOAD_BASE_URL || env.CUSTOM_STORAGE_PUBLIC_BASE_URL) {
    return 'custom';
  }
  return 'github';
}

function createPublisher(context) {
  switch (context.releaseProvider) {
    case 'github':
      return {
        provider: 'github',
        publisher: new GitHubPublisher(context.github)
      };
    case 'gitlab':
      return {
        provider: 'gitlab',
        publisher: new GitLabPublisher(context.gitlab)
      };
    case 'gitea':
      return {
        provider: 'gitea',
        publisher: new GiteaPublisher(context.gitea)
      };
    case 'custom':
    case 'custom-storage':
      return {
        provider: 'custom-storage',
        publisher: new CustomStoragePublisher(context.customStorage)
      };
    default:
      throw new Error(`RELEASE_PROVIDER no soportado: ${context.releaseProvider}`);
  }
}

async function runPublishRelease({ env = process.env, logger = console } = {}) {
  logger.log('🚀 Iniciando publicación de release...\n');

  const context = resolveContextFromEnv(env);
  const { provider, publisher } = createPublisher(context);
  const errors = publisher.validate();

  if (!fs.existsSync(context.releaseDir)) {
    errors.push(`Directorio de releases no encontrado: ${context.releaseDir}`);
  }

  if (errors.length > 0) {
    logger.error('❌ Validación fallida:');
    errors.forEach((error) => logger.error(`   - ${error}`));
    throw new Error('RELEASE_VALIDATION_FAILED');
  }

  const tag = publisher.getTagName();
  const assets = findReleaseAssets(context.releaseDir);

  if (assets.length === 0) {
    logger.warn('⚠️  No se encontraron archivos ZIP para adjuntar');
  } else {
    logger.log(`📂 ${assets.length} archivo(s) encontrado(s):`);
    assets.forEach((asset) => {
      logger.log(`   - ${asset.name}`);
    });
  }

  const notes = generateReleaseNotes({ tag, assets });
  const { release, uploadedAssets } = await publisher.publish({ tag, notes, assets });
  const published = buildPublishedArtifacts({
    provider,
    tag,
    release,
    uploadedAssets
  });

  const publishedFile = path.join(context.releaseDir, 'published-artifacts.json');
  writePublishedArtifacts(publishedFile, published);

  logger.log('\n✨ ¡Release completada exitosamente!');
  logger.log(`📌 URL: ${release.html_url}`);
  logger.log(`📄 Artifacts map: ${publishedFile}`);

  return { release, uploadedAssets, publishedFile };
}

if (require.main === module) {
  runPublishRelease().catch((error) => {
    console.error('\n❌ Error fatal:', error.message);
    process.exit(1);
  });
}

module.exports = {
  runPublishRelease,
  resolveContextFromEnv,
  detectReleaseProvider,
  createPublisher
};
