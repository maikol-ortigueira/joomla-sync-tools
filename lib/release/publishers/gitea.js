const fs = require('fs');
const path = require('path');
const https = require('https');

class GiteaPublisher {
  constructor({
    apiBaseUrl,
    owner,
    repo,
    token,
    ref
  }) {
    this.apiBaseUrl = (apiBaseUrl || '').replace(/\/+$/, '');
    this.owner = owner || '';
    this.repo = repo || '';
    this.token = token || '';
    this.ref = ref || '';
  }

  validate() {
    const errors = [];
    if (!this.apiBaseUrl) {
      errors.push('GITEA_SERVER_URL o GITHUB_SERVER_URL no está configurado');
    }
    if (!this.owner || !this.repo) {
      errors.push('GITEA_REPOSITORY/GITHUB_REPOSITORY no está configurado. Formato esperado: owner/repo');
    }
    if (!this.token) {
      errors.push('GITEA_TOKEN no está configurado');
    }
    if (!this.ref.startsWith('refs/tags/')) {
      errors.push(`Se esperaba un tag, pero se recibió: ${this.ref}`);
    }
    return errors;
  }

  getTagName() {
    return this.ref.replace('refs/tags/', '');
  }

  makeRequest(method, requestPath, body = null, headers = {}) {
    const base = new URL(this.apiBaseUrl);
    return new Promise((resolve, reject) => {
      const options = {
        hostname: base.hostname,
        port: base.port || 443,
        path: `${base.pathname.replace(/\/$/, '')}${requestPath}`,
        method,
        headers: {
          Authorization: `token ${this.token}`,
          Accept: 'application/json',
          'User-Agent': 'joomla-sync-tools',
          ...headers
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({
              status: res.statusCode,
              data: data ? JSON.parse(data) : null
            });
            return;
          }
          reject(new Error(`Gitea API error (${res.statusCode}): ${data}`));
        });
      });

      req.on('error', reject);
      if (body) {
        req.write(body);
      }
      req.end();
    });
  }

  async createRelease(tag, body) {
    const payload = JSON.stringify({
      tag_name: tag,
      name: tag,
      body,
      draft: false,
      prerelease: false
    });
    const response = await this.makeRequest(
      'POST',
      `/repos/${this.owner}/${this.repo}/releases`,
      payload,
      { 'Content-Type': 'application/json' }
    );
    return {
      ...response.data,
      html_url: response.data.html_url || null
    };
  }

  uploadAsset(releaseId, assetPath, assetName) {
    const fileContent = fs.readFileSync(assetPath);

    return this.makeRequest(
      'POST',
      `/repos/${this.owner}/${this.repo}/releases/${releaseId}/assets?name=${encodeURIComponent(assetName)}`,
      fileContent,
      {
        'Content-Type': 'application/zip',
        'Content-Length': fileContent.length
      }
    ).then((response) => ({
      ...response.data,
      browser_download_url: response.data.browser_download_url || response.data.download_url || null
    }));
  }

  async publish({ tag, notes, assets }) {
    const release = await this.createRelease(tag, notes);
    const uploadedAssets = [];
    for (const asset of assets) {
      const remote = await this.uploadAsset(release.id, asset.path, path.basename(asset.name));
      uploadedAssets.push({
        local: asset,
        remote
      });
    }
    return { release, uploadedAssets };
  }
}

module.exports = GiteaPublisher;
