#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const GitHubPublisher = require('../lib/release/publishers/github');
const { findReleaseAssets } = require('../lib/release/release-assets');
const { generateReleaseNotes } = require('../lib/release/release-notes');
const { buildPublishedArtifacts, writePublishedArtifacts } = require('../lib/release/published-artifacts');

function resolveContextFromEnv(env = process.env) {
  const [owner = '', repo = ''] = (env.GITHUB_REPOSITORY || '').split('/');
  const workspaceDir = env.GITHUB_WORKSPACE || process.cwd();
  const projectWorkspace = env.PROJECT_WORKSPACE || workspaceDir;
  const releaseDir = path.join(projectWorkspace, 'releases');

  return {
    owner,
    repo,
    token: env.GITHUB_TOKEN || '',
    ref: env.GITHUB_REF || '',
    releaseDir
  };
}

async function runPublishRelease({ env = process.env, logger = console } = {}) {
  logger.log('🚀 Iniciando publicación de release...\n');

  const context = resolveContextFromEnv(env);
  const publisher = new GitHubPublisher(context);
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
    provider: 'github',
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
  resolveContextFromEnv
};
