const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const VERSION_PATTERN = /^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/;

function normalizeVersion(value) {
  if (typeof value !== 'string') {
    return null;
  }
  let version = value.trim();
  if (!version || version.includes('{') || version.includes('}')) {
    return null;
  }
  if (version.startsWith('v')) {
    version = version.slice(1);
  }
  return VERSION_PATTERN.test(version) ? version : null;
}

function readManifestVersion(manifestPath) {
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    return null;
  }
  const content = fs.readFileSync(manifestPath, 'utf8');
  const match = content.match(/<version[^>]*>([^<]+)<\/version>/i);
  return normalizeVersion(match ? match[1].trim() : null);
}

function readReleaseConfigVersion(configFile) {
  if (!configFile || !fs.existsSync(configFile)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    return normalizeVersion(parsed?.release?.version);
  } catch {
    return null;
  }
}

function readTagVersion(ref, projectPath) {
  const normalizedRef = String(ref || '').trim();
  if (normalizedRef.startsWith('refs/tags/')) {
    return normalizeVersion(normalizedRef.slice('refs/tags/'.length));
  }
  if (normalizedRef.startsWith('v')) {
    return normalizeVersion(normalizedRef);
  }

  try {
    const gitTag = execSync('git describe --tags --exact-match HEAD 2>/dev/null || echo ""', {
      cwd: projectPath || process.cwd(),
      encoding: 'utf8'
    }).trim();
    return normalizeVersion(gitTag);
  } catch {
    return null;
  }
}

function readExtensionsConfigVersion(projectPath) {
  if (!projectPath) {
    return null;
  }
  const configFile = path.join(projectPath, 'extensions-config.json');
  if (!fs.existsSync(configFile)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    return normalizeVersion(parsed.version);
  } catch {
    return null;
  }
}

function resolveReleaseVersion({
  manifestPath,
  releaseConfigFile,
  releaseConfigVersion,
  workspace,
  ref
} = {}) {
  return readManifestVersion(manifestPath)
    || normalizeVersion(releaseConfigVersion)
    || readReleaseConfigVersion(releaseConfigFile)
    || readTagVersion(ref, workspace)
    || readExtensionsConfigVersion(workspace);
}

module.exports = {
  normalizeVersion,
  readManifestVersion,
  readReleaseConfigVersion,
  readTagVersion,
  readExtensionsConfigVersion,
  resolveReleaseVersion
};
