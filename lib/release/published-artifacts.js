const fs = require('fs');
const path = require('path');

function buildPublishedArtifacts({
  provider,
  tag,
  release = null,
  uploadedAssets = []
}) {
  return {
    provider,
    tag,
    releaseUrl: release?.html_url || null,
    generatedAt: new Date().toISOString(),
    artifacts: uploadedAssets.map(({ local, remote }) => ({
      relativePath: local.name,
      fileName: path.basename(local.name),
      size: local.size,
      downloadUrl: remote?.browser_download_url || null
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
