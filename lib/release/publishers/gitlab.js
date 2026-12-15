const fs = require('fs');
const path = require('path');
const https = require('https');

class GitLabPublisher {
  constructor({
    apiBaseUrl,
    projectId,
    token,
    ref,
    serverUrl,
    tokenType = 'private'
  }) {
    this.apiBaseUrl = (apiBaseUrl || '').replace(/\/+$/, '');
    this.projectId = projectId || '';
    this.token = token || '';
    this.ref = ref || '';
    this.serverUrl = (serverUrl || '').replace(/\/+$/, '');
    this.authMode = tokenType === 'job' ? 'job' : 'private';
  }

  validate() {
    const errors = [];
    if (!this.apiBaseUrl) {
      errors.push('CI_API_V4_URL no está configurado');
    }
    if (!this.projectId) {
      errors.push('CI_PROJECT_ID no está configurado');
    }
    if (!this.token) {
      errors.push('GITLAB_TOKEN o CI_JOB_TOKEN no está configurado');
    }
    if (!this.getTagName()) {
      errors.push(`No se pudo resolver el tag desde ref/tag: ${this.ref}`);
    }
    return errors;
  }

  getTagName() {
    if (!this.ref) {
      return '';
    }
    if (this.ref.startsWith('refs/tags/')) {
      return this.ref.replace('refs/tags/', '');
    }
    return this.ref;
  }

  makeRequest(method, requestPath, body = null, headers = {}) {
    const base = new URL(this.apiBaseUrl);
    const authHeader = this.authMode === 'job'
      ? { 'JOB-TOKEN': this.token }
      : { 'PRIVATE-TOKEN': this.token };

    return new Promise((resolve, reject) => {
      const options = {
        hostname: base.hostname,
        port: base.port || 443,
        path: `${base.pathname.replace(/\/$/, '')}${requestPath}`,
        method,
        headers: {
          ...authHeader,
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
          reject(new Error(`GitLab API error (${res.statusCode}): ${data}`));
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
      description: body
    });
    const response = await this.makeRequest(
      'POST',
      `/projects/${encodeURIComponent(this.projectId)}/releases`,
      payload,
      { 'Content-Type': 'application/json' }
    );
    return {
      ...response.data,
      html_url: response.data._links?.self || response.data._links?.edit_url || null
    };
  }

  async uploadAsset(tag, asset) {
    const fileContent = fs.readFileSync(asset.path);
    const normalizedName = asset.name.split('/').join('__');
    const packagePath = `/projects/${encodeURIComponent(this.projectId)}/packages/generic/joomla-sync-releases/${encodeURIComponent(tag)}/${encodeURIComponent(normalizedName)}`;

    await this.makeRequest(
      'PUT',
      packagePath,
      fileContent,
      {
        'Content-Type': 'application/zip',
        'Content-Length': fileContent.length
      }
    );

    const directUrl = `${this.apiBaseUrl}/projects/${encodeURIComponent(this.projectId)}/packages/generic/joomla-sync-releases/${encodeURIComponent(tag)}/${encodeURIComponent(normalizedName)}`;
    const linkPayload = JSON.stringify({
      name: path.basename(asset.name),
      url: directUrl,
      link_type: 'other'
    });

    const linked = await this.makeRequest(
      'POST',
      `/projects/${encodeURIComponent(this.projectId)}/releases/${encodeURIComponent(tag)}/assets/links`,
      linkPayload,
      { 'Content-Type': 'application/json' }
    );

    return {
      ...linked.data,
      browser_download_url: linked.data.url || directUrl
    };
  }

  async publish({ tag, notes, assets }) {
    const release = await this.createRelease(tag, notes);
    const uploadedAssets = [];
    for (const asset of assets) {
      const remote = await this.uploadAsset(tag, asset);
      uploadedAssets.push({
        local: asset,
        remote
      });
    }

    return { release, uploadedAssets };
  }
}

module.exports = GitLabPublisher;
