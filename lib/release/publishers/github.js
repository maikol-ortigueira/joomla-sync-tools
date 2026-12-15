const fs = require('fs');
const path = require('path');
const https = require('https');

class GitHubPublisher {
  constructor({
    owner,
    repo,
    token,
    ref
  }) {
    this.owner = owner || '';
    this.repo = repo || '';
    this.token = token || '';
    this.ref = ref || '';
  }

  validate() {
    const errors = [];
    if (!this.owner || !this.repo) {
      errors.push('GITHUB_REPOSITORY no está configurado. Formato esperado: owner/repo');
    }
    if (!this.token) {
      errors.push('GITHUB_TOKEN no está configurado');
    }
    if (!this.ref.startsWith('refs/tags/')) {
      errors.push(`Se esperaba un tag, pero se recibió: ${this.ref}`);
    }
    return errors;
  }

  getTagName() {
    return this.ref.replace('refs/tags/', '');
  }

  makeGitHubRequest(method, requestPath, body = null) {
    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'api.github.com',
        port: 443,
        path: requestPath,
        method,
        headers: {
          Authorization: `token ${this.token}`,
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'joomla-sync-tools',
          'Content-Type': 'application/json'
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
          reject(new Error(`GitHub API error (${res.statusCode}): ${data}`));
        });
      });

      req.on('error', reject);
      if (body) {
        req.write(JSON.stringify(body));
      }
      req.end();
    });
  }

  async createRelease(tag, body) {
    const payload = {
      tag_name: tag,
      name: tag,
      body,
      draft: false,
      prerelease: false
    };
    const response = await this.makeGitHubRequest(
      'POST',
      `/repos/${this.owner}/${this.repo}/releases`,
      payload
    );
    return response.data;
  }

  uploadAsset(releaseId, assetPath, assetName) {
    const fileContent = fs.readFileSync(assetPath);

    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'uploads.github.com',
        port: 443,
        path: `/repos/${this.owner}/${this.repo}/releases/${releaseId}/assets?name=${encodeURIComponent(assetName)}`,
        method: 'POST',
        headers: {
          Authorization: `token ${this.token}`,
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'joomla-sync-tools',
          'Content-Type': 'application/zip',
          'Content-Length': fileContent.length
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data ? JSON.parse(data) : {});
            return;
          }
          reject(new Error(`GitHub API error (${res.statusCode}): ${data}`));
        });
      });

      req.on('error', reject);
      req.write(fileContent);
      req.end();
    });
  }

  async uploadAssets(releaseId, assets) {
    const uploaded = [];
    for (const asset of assets) {
      const remote = await this.uploadAsset(releaseId, asset.path, path.basename(asset.name));
      uploaded.push({
        local: asset,
        remote
      });
    }
    return uploaded;
  }

  async publish({ tag, notes, assets }) {
    const release = await this.createRelease(tag, notes);
    const uploadedAssets = assets.length > 0
      ? await this.uploadAssets(release.id, assets)
      : [];
    return { release, uploadedAssets };
  }
}

module.exports = GitHubPublisher;
