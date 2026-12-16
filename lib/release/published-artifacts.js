const fs = require('fs');
const path = require('path');

function buildPublishedArtifacts({
  provider,
  tag,
  release = null,
  uploadedAssets = []
}) {
  const resolveDownloadUrl = (remote = {}) => {
    if (provider === 'github') {
      return remote.url || remote.browser_download_url || remote.download_url || null;
    }
    return remote.browser_download_url || remote.download_url || remote.url || null;
  };

  return {
    provider,
    tag,
    releaseUrl: release?.html_url || null,
    generatedAt: new Date().toISOString(),
    artifacts: uploadedAssets.map(({ local, remote }) => ({
      relativePath: local.name,
      fileName: path.basename(local.name),
      size: local.size,
      id: remote.id || null,
      digest: remote.digest || null,
      downloadUrl: resolveDownloadUrl(remote)
    }))
  };
}

function writePublishedArtifacts(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

module.exports = {
  buildPublishedArtifacts,
  writePublishedArtifacts
};
