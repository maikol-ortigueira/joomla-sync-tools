const crypto = require('crypto');

class GitHubClient {
  constructor(config) {
    this.config = config;
    this.installationToken = null;
    this.installationTokenExpiresAt = 0;
  }

  async getToken() {
    if (this.config.token) {
      return this.config.token;
    }
    if (!this.config.appId || !this.config.installationId || !this.config.privateKey) {
      throw new Error('GitHub App credentials or GITHUB_TOKEN are not configured');
    }

    if (this.installationToken && Date.now() < this.installationTokenExpiresAt - 60_000) {
      return this.installationToken;
    }

    const jwt = this.createAppJwt();
    const response = await fetch(
      `https://api.github.com/app/installations/${this.config.installationId}/access_tokens`,
      {
        method: 'POST',
        headers: this.jsonHeaders(jwt)
      }
    );
    if (!response.ok) {
      throw new Error(`GitHub installation token request failed with ${response.status}`);
    }
    const payload = await response.json();
    this.installationToken = payload.token;
    this.installationTokenExpiresAt = Date.parse(payload.expires_at);
    return this.installationToken;
  }

  createAppJwt() {
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      iat: now - 30,
      exp: now + 9 * 60,
      iss: this.config.appId
    })).toString('base64url');
    const signingInput = `${header}.${payload}`;
    const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), this.config.privateKey)
      .toString('base64url');
    return `${signingInput}.${signature}`;
  }

  async downloadAsset(owner, repository, assetId) {
    return this.downloadUrl(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/releases/assets/${assetId}`
    );
  }

  canAuthenticate() {
    return Boolean(
      this.config.token
      || (this.config.appId && this.config.installationId && this.config.privateKey)
    );
  }

  isGitHubAssetUrl(value) {
    try {
      return ['api.github.com', 'github.com', 'uploads.github.com'].includes(new URL(value).hostname);
    } catch {
      return false;
    }
  }

  async downloadUrl(url) {
    if (!this.isGitHubAssetUrl(url)) {
      throw new Error('Refusing to send GitHub credentials to a non-GitHub URL');
    }
    const token = await this.getToken();
    const response = await fetch(url, {
      headers: {
        Accept: 'application/octet-stream',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'joomla-sync-tools-update-server'
      },
      redirect: 'follow'
    });
    if (!response.ok) {
      throw new Error(`GitHub asset download failed with ${response.status}`);
    }
    return response;
  }

  jsonHeaders(token) {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'joomla-sync-tools-update-server'
    };
  }
}

module.exports = GitHubClient;
