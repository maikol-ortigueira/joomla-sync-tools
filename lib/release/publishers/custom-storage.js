const fs = require('fs');
const http = require('http');
const https = require('https');

class CustomStoragePublisher {
  constructor({
    uploadBaseUrl,
    publicBaseUrl,
    token,
    ref
  }) {
    this.uploadBaseUrl = (uploadBaseUrl || '').replace(/\/+$/, '');
    this.publicBaseUrl = (publicBaseUrl || '').replace(/\/+$/, '');
    this.token = token || '';
    this.ref = ref || '';
  }

  validate() {
    const errors = [];
    if (!this.uploadBaseUrl) {
      errors.push('CUSTOM_STORAGE_UPLOAD_BASE_URL no está configurado');
    }
    if (!this.publicBaseUrl) {
      errors.push('CUSTOM_STORAGE_PUBLIC_BASE_URL no está configurado');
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

  buildUrl(baseUrl, segments = []) {
    const normalized = segments
      .filter(Boolean)
      .map((segment) => String(segment).split('/').filter(Boolean).map(encodeURIComponent).join('/'))
      .filter(Boolean)
      .join('/');
    return normalized ? `${baseUrl}/${normalized}` : baseUrl;
  }

  request({ method, targetUrl, body, contentType = 'application/octet-stream' }) {
    const parsedUrl = new URL(targetUrl);
    const client = parsedUrl.protocol === 'http:' ? http : https;
    const headers = {
      'Content-Type': contentType,
      'Content-Length': body.length
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    return new Promise((resolve, reject) => {
      const req = client.request({
        method,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        headers
      }, (res) => {
        let responseData = '';
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({
              status: res.statusCode,
              data: responseData
            });
            return;
          }
          reject(new Error(`Custom storage error (${res.statusCode}): ${responseData}`));
        });
      });

      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  async uploadAsset(tag, asset) {
    const fileContent = fs.readFileSync(asset.path);
    const uploadUrl = this.buildUrl(this.uploadBaseUrl, [tag, asset.name]);

    await this.request({
      method: 'PUT',
      targetUrl: uploadUrl,
      body: fileContent,
      contentType: 'application/zip'
    });

    return {
      browser_download_url: this.buildUrl(this.publicBaseUrl, [tag, asset.name]),
      upload_url: uploadUrl
    };
  }

  async publish({ tag, assets }) {
    const uploadedAssets = [];
    for (const asset of assets) {
      const remote = await this.uploadAsset(tag, asset);
      uploadedAssets.push({
        local: asset,
        remote
      });
    }

    return {
      release: {
        id: tag,
        tag_name: tag,
        html_url: this.buildUrl(this.publicBaseUrl, [tag])
      },
      uploadedAssets
    };
  }
}

module.exports = CustomStoragePublisher;
