#!/usr/bin/env node

class UpdateReleaseRegistrar {
  constructor(env = process.env, fetchImpl = fetch) {
    this.env = env;
    this.fetch = fetchImpl;
    this.serverUrl = (env.UPDATES_SERVER_URL || '').replace(/\/$/, '');
    this.serverToken = env.UPDATES_SERVER_API_TOKEN || '';
    this.extensionSlug = env.UPDATES_EXTENSION_SLUG || '';
    this.repository = env.GITHUB_REPOSITORY || '';
    this.githubToken = env.GITHUB_TOKEN || '';
    this.ref = env.GITHUB_REF || '';
    this.assetName = env.UPDATE_ASSET_NAME || '';
    this.joomlaVersions = (env.JOOMLA_UPDATE_VERSIONS || '4,5,6')
      .split(',')
      .map((version) => version.trim())
      .filter(Boolean);
  }

  validate() {
    const required = {
      UPDATES_SERVER_URL: this.serverUrl,
      UPDATES_SERVER_API_TOKEN: this.serverToken,
      UPDATES_EXTENSION_SLUG: this.extensionSlug,
      GITHUB_REPOSITORY: this.repository,
      GITHUB_TOKEN: this.githubToken
    };
    const missing = Object.entries(required)
      .filter(([, value]) => !value)
      .map(([name]) => name);
    if (!this.ref.startsWith('refs/tags/')) {
      missing.push('GITHUB_REF (tag)');
    }
    if (missing.length) {
      throw new Error(`Missing required configuration: ${missing.join(', ')}`);
    }
  }

  getTagName() {
    return this.ref.replace('refs/tags/', '');
  }

  getVersion() {
    const version = this.getTagName().replace(/^v/, '');
    if (!/^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
      throw new Error(`Tag does not contain a supported version: ${this.getTagName()}`);
    }
    return version;
  }

  async getRelease() {
    const response = await this.githubRequest(
      `https://api.github.com/repos/${this.repository}/releases/tags/${encodeURIComponent(this.getTagName())}`
    );
    return response;
  }

  selectAsset(release) {
    const assets = release.assets || [];
    if (this.assetName) {
      const configured = this.assetName.replace(/\\/g, '/');
      const configuredMatches = assets.filter((asset) =>
        asset.name === configured || asset.name.split('/').pop() === configured.split('/').pop()
      );
      if (configuredMatches.length !== 1) {
        throw new Error(`UPDATE_ASSET_NAME matched ${configuredMatches.length} release assets`);
      }
      return configuredMatches[0];
    }

    const version = this.getVersion();
    const versionedPackages = assets.filter((asset) =>
      asset.name.split('/').pop().startsWith('pkg_')
      && asset.name.endsWith(`.v${version}.zip`)
    );
    if (versionedPackages.length !== 1) {
      throw new Error(
        `Expected exactly one pkg_ asset for v${version}; found ${versionedPackages.length}. Set UPDATE_ASSET_NAME.`
      );
    }
    return versionedPackages[0];
  }

  async registerRelease() {
    this.validate();
    const release = await this.getRelease();
    const asset = this.selectAsset(release);
    const payload = {
      version: this.getVersion(),
      assetName: asset.name,
      assetId: asset.id,
      releaseTag: this.getTagName(),
      description: release.body || '',
      joomlaVersions: this.joomlaVersions,
      publishedAt: release.published_at || new Date().toISOString()
    };
    const endpoint = `${this.serverUrl}/api/v1/extensions/${encodeURIComponent(this.extensionSlug)}/releases`;
    const response = await this.fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.serverToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `${this.extensionSlug}-${this.getTagName()}`
      },
      body: JSON.stringify(payload)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Update server rejected release with ${response.status}: ${body.message || body.error || 'unknown error'}`);
    }
    return { registered: body, asset, endpoint };
  }

  async verifyFeed() {
    const feedUrl = `${this.serverUrl}/joomla/${encodeURIComponent(this.extensionSlug)}/updates.xml`;
    const response = await this.fetch(feedUrl);
    const body = await response.text();
    if (!response.ok || !body.includes(`<version>${this.getVersion()}</version>`)) {
      throw new Error(`Registered version was not found in ${feedUrl}`);
    }
    return feedUrl;
  }

  async githubRequest(url) {
    const response = await this.fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.githubToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'joomla-sync-tools'
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`GitHub API rejected request with ${response.status}: ${body.message || 'unknown error'}`);
    }
    return body;
  }

  async run() {
    const { registered, asset } = await this.registerRelease();
    const feedUrl = await this.verifyFeed();
    console.log(`Registered ${registered.extension} ${registered.version} using asset ${asset.name}`);
    console.log(`Verified update feed: ${feedUrl}`);
  }
}

if (require.main === module) {
  const registrar = new UpdateReleaseRegistrar();
  registrar.run().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = UpdateReleaseRegistrar;
