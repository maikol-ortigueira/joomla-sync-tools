#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const {
  resolveChangelogForVersion,
  resolveChangelogPath
} = require('../lib/update-server/changelog');
const { loadReleaseConfig } = require('../lib/update-server/release-config');
const { loadExtensionsConfig } = require('../lib/extensions-config');
const { resolveReleaseVersion } = require('../lib/release-version');

class UpdateReleaseRegistrar {
  constructor(env = process.env, fetchImpl = fetch) {
    this.env = env;
    this.fetch = fetchImpl;
    const envFile = path.resolve(process.cwd(), '.env');
    const localEnv = env === process.env && fs.existsSync(envFile)
      ? dotenv.parse(fs.readFileSync(envFile))
      : {};
    this.projectWorkspace = env.PROJECT_WORKSPACE || localEnv.PROJECT_WORKSPACE || '';
    this.variantName = (env.UPDATE_VARIANT || localEnv.UPDATE_VARIANT || '').trim();
    this.configFileOverride = env.UPDATES_CONFIG_FILE
      || localEnv.UPDATES_CONFIG_FILE
      || this.resolveVariantConfigOverride(this.variantName, this.projectWorkspace)
      || '';
    this.releaseConfig = loadReleaseConfig({
      workspace: this.projectWorkspace,
      override: this.configFileOverride,
      extensionSlug: env.UPDATES_EXTENSION_SLUG
        || localEnv.UPDATES_EXTENSION_SLUG
        || env.UPDATES_EXTENSION_ELEMENT
        || localEnv.UPDATES_EXTENSION_ELEMENT
        || '',
      extensionType: env.UPDATES_EXTENSION_TYPE || localEnv.UPDATES_EXTENSION_TYPE || 'package'
    });

    this.serverUrl = (
      env.UPDATES_SERVER_URL
      || localEnv.UPDATES_SERVER_URL
      || this.releaseConfigValue('updateServer.url')
      || ''
    ).replace(/\/$/, '');
    this.serverToken = env.UPDATES_SERVER_API_TOKEN || '';
    this.extensionSlug = (
      env.UPDATES_EXTENSION_SLUG
      || localEnv.UPDATES_EXTENSION_SLUG
      || this.releaseConfigValue('updateServer.extensionSlug')
      || ''
    );
    this.extensionElement = (
      env.UPDATES_EXTENSION_ELEMENT
      || localEnv.UPDATES_EXTENSION_ELEMENT
      || this.releaseConfigValue('updateServer.extensionElement')
      || ''
    );
    this.extensionType = (
      env.UPDATES_EXTENSION_TYPE
      || localEnv.UPDATES_EXTENSION_TYPE
      || this.releaseConfigValue('updateServer.extensionType')
      || 'package'
    );
    this.changelogFileOverride = env.UPDATE_CHANGELOG_FILE || localEnv.UPDATE_CHANGELOG_FILE || '';
    this.repository = env.GITHUB_REPOSITORY || '';
    this.githubToken = env.GITHUB_TOKEN || '';
    this.ref = env.GITHUB_REF || '';
    this.joomlaVersions = this.resolveJoomlaVersions(
      env.JOOMLA_UPDATE_VERSIONS,
      localEnv.JOOMLA_UPDATE_VERSIONS,
      this.releaseConfigValue('release.joomlaVersions')
    );
    this.stabilityOverride = (env.UPDATE_STABILITY || localEnv.UPDATE_STABILITY || '').trim().toLowerCase() || null;
    this.stability = this.stabilityOverride || 'stable';
    this.phpMinimum = env.PHP_MINIMUM
      || localEnv.PHP_MINIMUM
      || this.releaseConfigValue('release.phpMinimum')
      || '';
    this.infoUrlTemplate = env.UPDATE_INFO_URL
      || localEnv.UPDATE_INFO_URL
      || this.releaseConfigValue('release.infoUrlTemplate')
      || '';
    this.infoUrlTitle = env.UPDATE_INFO_URL_TITLE
      || localEnv.UPDATE_INFO_URL_TITLE
      || this.releaseConfigValue('release.infoUrlTitle')
      || '';
    this.includeDescription = this.resolveIncludeDescription(
      env.UPDATE_INCLUDE_DESCRIPTION,
      localEnv.UPDATE_INCLUDE_DESCRIPTION,
      this.releaseConfigValue('release.includeDescription')
    );
    this.resolvedVersion = resolveReleaseVersion({
      manifestPath: this.resolveManifestPath(),
      releaseConfigFile: this.releaseConfig && this.releaseConfig.filePath
        ? this.releaseConfig.filePath
        : '',
      releaseConfigVersion: this.releaseConfigValue('release.version'),
      workspace: this.projectWorkspace,
      ref: env.GITHUB_REF || localEnv.GITHUB_REF || ''
    });
    this.publishedArtifactsFile = this.resolvePublishedArtifactsFile(
      env.PUBLISHED_ARTIFACTS_FILE || localEnv.PUBLISHED_ARTIFACTS_FILE || ''
    );
  }

  resolveVariantConfigOverride(variantName, workspace) {
    if (!variantName || !workspace) {
      return '';
    }
    const loaded = loadExtensionsConfig(workspace);
    if (!loaded || !loaded.config || !loaded.config.variants) {
      throw new Error(
        `UPDATE_VARIANT=${variantName} requires variants in ${path.join(workspace, 'extensions-config.json')}`
      );
    }
    const variant = loaded.config.variants[variantName];
    if (!variant) {
      throw new Error(`Unknown UPDATE_VARIANT "${variantName}"`);
    }
    if (variant.enabled === false) {
      throw new Error(`UPDATE_VARIANT "${variantName}" is disabled in extensions-config.json`);
    }
    if (!variant.releaseConfigFile) {
      throw new Error(`Variant "${variantName}" must define releaseConfigFile`);
    }
    return variant.releaseConfigFile;
  }

  validate() {
    const required = {
      UPDATES_SERVER_URL: this.serverUrl,
      UPDATES_SERVER_API_TOKEN: this.serverToken,
      UPDATES_EXTENSION_SLUG: this.extensionSlug
    };
    const externalAsset = this.getPublishedArtifact(this.getVersion(), { throwOnMultiple: true });
    if (!externalAsset) {
      required.GITHUB_REPOSITORY = this.repository;
      required.GITHUB_TOKEN = this.githubToken;
    }
    const missing = Object.entries(required)
      .filter(([, value]) => !value)
      .map(([name]) => name);
    if (!this.ref.startsWith('refs/tags/')) {
      missing.push('GITHUB_REF (tag)');
    }
    if (missing.length) {
      throw new Error(`Missing required configuration: ${missing.join(', ')}`);
    }
    const stability = this.resolveStability();
    console.log('Release Tag Analysis:');
    console.log(`   Tag: ${this.getTagName()}`);
    console.log(`   Version: ${this.getVersion()}`);
    console.log(`   Stability: ${stability}${this.stabilityOverride ? ' (manual)' : ' (auto-detected)'}`);
    if (this.releaseConfig && this.releaseConfig.filePath) {
      console.log(`   Release config: ${this.releaseConfig.filePath}`);
    }
  }

  getTagName() {
    return this.ref.replace('refs/tags/', '');
  }

  resolveManifestPath() {
    if (!this.releaseConfig || !this.releaseConfig.filePath) {
      return null;
    }
    const extensionDir = path.dirname(this.releaseConfig.filePath);
    if (!fs.existsSync(extensionDir)) {
      return null;
    }
    const manifestNames = [
      `${path.basename(extensionDir)}.xml`,
      'manifest.xml',
      'package.xml'
    ];
    for (const name of manifestNames) {
      const candidate = path.join(extensionDir, name);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    const xmlFile = fs.readdirSync(extensionDir).find((name) => name.endsWith('.xml'));
    return xmlFile ? path.join(extensionDir, xmlFile) : null;
  }

  getVersion() {
    if (this.resolvedVersion) {
      return this.resolvedVersion;
    }
    const version = this.getTagName().replace(/^v/, '');
    if (!/^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
      throw new Error(`Tag does not contain a supported version: ${this.getTagName()}`);
    }
    return version;
  }

  detectStabilityFromTag(tagName = this.getTagName()) {
    const normalizedTag = String(tagName).toLowerCase();
    if (/(?:^|[-.])rc(?:$|[.-]|\d)/.test(normalizedTag)) {
      return 'rc';
    }
    if (/(?:^|[-.])(?:beta|b)(?:$|[.-]|\d)/.test(normalizedTag)) {
      return 'beta';
    }
    if (/(?:^|[-.])(?:alpha|a)(?:$|[.-]|\d)/.test(normalizedTag)) {
      return 'alpha';
    }
    if (normalizedTag.startsWith('dev-') || /(?:^|[-.])dev(?:$|[.-])/.test(normalizedTag)) {
      return 'dev';
    }
    return 'stable';
  }

  resolveStability() {
    if (!this.stabilityOverride) {
      return this.detectStabilityFromTag();
    }
    if (!['stable', 'beta', 'rc', 'alpha', 'dev'].includes(this.stabilityOverride)) {
      throw new Error(`Invalid UPDATE_STABILITY: ${this.stabilityOverride}`);
    }
    return this.stabilityOverride;
  }

  async getRelease() {
    const response = await this.githubRequest(
      `https://api.github.com/repos/${this.repository}/releases/tags/${encodeURIComponent(this.getTagName())}`
    );
    return response;
  }

  selectAsset(release) {
    const assets = release.assets || [];
    const version = this.getVersion();
    const expectedName = this.expectedAssetName(version);
    const versionedPackages = assets.filter((asset) => {
      const filename = asset.name.split('/').pop();
      return this.matchesExpectedAsset(filename, version, expectedName);
    });
    if (versionedPackages.length !== 1) {
      throw new Error(
        `Expected exactly one ${expectedName} asset; found ${versionedPackages.length}`
      );
    }
    return versionedPackages[0];
  }

  resolvePublishedArtifactsFile(explicitPath) {
    if (explicitPath) {
      return path.isAbsolute(explicitPath)
        ? explicitPath
        : path.resolve(process.cwd(), explicitPath);
    }
    if (!this.projectWorkspace) {
      return '';
    }
    return path.join(this.projectWorkspace, 'releases', 'published-artifacts.json');
  }

  getPublishedArtifacts() {
    if (!this.publishedArtifactsFile || !fs.existsSync(this.publishedArtifactsFile)) {
      return null;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(this.publishedArtifactsFile, 'utf8'));
    } catch (error) {
      throw new Error(`Invalid published artifacts file: ${this.publishedArtifactsFile}`);
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.artifacts)) {
      throw new Error(`Invalid published artifacts structure: ${this.publishedArtifactsFile}`);
    }
    return parsed;
  }

  getPublishedArtifact(version = this.getVersion(), { throwOnMultiple = false } = {}) {
    const published = this.getPublishedArtifacts();
    if (!published) {
      return null;
    }
    const expectedName = this.expectedAssetName(version);
    const matches = published.artifacts.filter((artifact) => {
      const fileName = (artifact.fileName || '').split('/').pop();
      const relativePath = (artifact.relativePath || '').split('/').pop();
      return this.matchesExpectedAsset(fileName, version, expectedName)
        || this.matchesExpectedAsset(relativePath, version, expectedName);
    });
    if (matches.length === 0) {
      return null;
    }
    if (matches.length > 1 && throwOnMultiple) {
      throw new Error(`Expected exactly one ${expectedName} in published artifacts; found ${matches.length}`);
    }
    const match = matches[0];
    if (!match.downloadUrl) {
      throw new Error(`Published artifact ${expectedName} is missing downloadUrl`);
    }
    return {
      ...match,
      provider: published.provider || null
    };
  }

  expectedAssetName(version = this.getVersion()) {
    return `${this.resolveAssetElement()}.v${version}.zip`;
  }

  resolveAssetElement() {
    if (this.extensionElement) {
      return this.extensionElement;
    }
    const prefixes = {
      component: 'com_',
      module: 'mod_',
      package: 'pkg_',
      template: 'tpl_',
      library: 'lib_'
    };
    const prefix = prefixes[this.extensionType] || '';
    const cleanSlug = prefix && this.extensionSlug.startsWith(prefix)
      ? this.extensionSlug.slice(prefix.length)
      : this.extensionSlug;
    return this.extensionType === 'plugin'
      ? `plg_<group>_${this.extensionSlug}`
      : `${prefix}${cleanSlug}`;
  }

  matchesExpectedAsset(filename, version, expectedName = this.expectedAssetName(version)) {
    if (!filename) {
      return false;
    }
    const matchesSuffix = filename === expectedName
      || filename.endsWith(`.${expectedName}`)
      || filename.endsWith(`_${expectedName}`)
      || filename.endsWith(`-${expectedName}`);
    if (matchesSuffix) {
      return true;
    }
    if (this.extensionType === 'plugin') {
      if (this.extensionElement && this.extensionElement.startsWith('plg_')) {
        return false;
      }
      const escapedSlug = escapeRegExp(this.extensionElement || this.extensionSlug);
      const escapedVersion = escapeRegExp(version);
      return new RegExp(
        `^(?:.*[._-])?plg_[a-z0-9_.-]+_${escapedSlug}\\.v${escapedVersion}\\.zip$`
      ).test(filename);
    }
    return false;
  }

  syntheticAssetId(input) {
    const value = crypto.createHash('sha256')
      .update(String(input || ''))
      .digest('hex')
      .slice(0, 12);
    return parseInt(value, 16);
  }

  async registerRelease() {
    this.validate();
    const version = this.getVersion();
    const publishedArtifact = this.getPublishedArtifact(version);
    let release;
    let asset;
    if (publishedArtifact) {
      release = {
        body: '',
        published_at: publishedArtifact.publishedAt || new Date().toISOString()
      };
      asset = {
        id: Number.isSafeInteger(Number(publishedArtifact.id)) && Number(publishedArtifact.id) > 0
          ? Number(publishedArtifact.id)
          : this.syntheticAssetId(`${publishedArtifact.downloadUrl}|${publishedArtifact.fileName}`),
        name: publishedArtifact.fileName,
        size: publishedArtifact.size || null,
        digest: publishedArtifact.digest || null,
        externalUrl: publishedArtifact.downloadUrl
      };
      if (publishedArtifact.provider === 'github'
        && (!asset.digest || !publishedArtifact.id)
        && this.repository
        && this.githubToken) {
        const githubRelease = await this.getRelease();
        const githubAsset = this.selectAsset(githubRelease);
        release = githubRelease;
        asset.id = githubAsset.id;
        asset.size = githubAsset.size || asset.size;
        asset.digest = githubAsset.digest || asset.digest;
        asset.externalUrl = githubAsset.url || asset.externalUrl;
      }
      console.log(`Using published artifacts map: ${this.publishedArtifactsFile}`);
      console.log(`   Asset URL: ${publishedArtifact.downloadUrl}`);
    } else {
      release = await this.getRelease();
      asset = this.selectAsset(release);
    }
    const stability = this.resolveStability();
    const changelog = this.getChangelog();
    const infoUrl = this.renderTemplate(this.infoUrlTemplate, version);
    const infoUrlTitle = this.renderTemplate(this.infoUrlTitle, version);
    const payload = {
      version,
      assetName: asset.name,
      assetId: asset.id,
      releaseTag: this.getTagName(),
      description: this.includeDescription ? (release.body || '') : null,
      joomlaVersions: this.joomlaVersions,
      lengthBytes: asset.size || null,
      stability,
      phpMinimum: this.phpMinimum || null,
      infoUrl,
      infoUrlTitle,
      assetDownloadUrl: asset.externalUrl || null,
      ...this.parseDigest(asset.digest),
      publishedAt: release.published_at || new Date().toISOString(),
      changelog
    };
    const idempotencyKey = this.payloadIdempotencyKey(asset.id, payload);
    const endpoint = `${this.serverUrl}/api/v1/extensions/${encodeURIComponent(this.extensionSlug)}/releases`;
    const response = await this.fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.serverToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify(payload)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Update server rejected release with ${response.status}: ${body.message || body.error || 'unknown error'}`);
    }
    return { registered: body, asset, endpoint };
  }

  getChangelog() {
    const filePath = resolveChangelogPath({
      workspace: this.projectWorkspace,
      override: this.changelogFileOverride,
      extensionSlug: this.extensionSlug,
      extensionType: this.extensionType
    });
    if (!filePath) {
      return null;
    }
    return resolveChangelogForVersion(filePath, this.getVersion());
  }

  payloadIdempotencyKey(assetId, payload) {
    const baseKey = `${this.extensionSlug}-${this.getTagName()}-${assetId}`;
    const hash = crypto.createHash('sha256')
      .update(JSON.stringify(payload || {}))
      .digest('hex')
      .slice(0, 12);
    return `${baseKey}-payload-${hash}`;
  }

  resolveJoomlaVersions(envValue, localValue, configValue) {
    if (Array.isArray(configValue) && !envValue && !localValue) {
      return configValue.map(String);
    }
    return (envValue || localValue || '4,5,6')
      .split(',')
      .map((version) => version.trim())
      .filter(Boolean);
  }

  releaseConfigValue(key) {
    if (!this.releaseConfig) {
      return null;
    }
    return key.split('.').reduce((value, segment) => (
      value && Object.prototype.hasOwnProperty.call(value, segment) ? value[segment] : null
    ), this.releaseConfig.config);
  }

  renderTemplate(template, version = this.getVersion()) {
    if (!template) {
      return null;
    }
    return String(template)
      .replaceAll('{version}', version)
      .replaceAll('{tag}', this.getTagName());
  }

  resolveIncludeDescription(envValue, localValue, configValue) {
    if (envValue !== undefined && envValue !== null && envValue !== '') {
      return this.parseBoolean(envValue, 'UPDATE_INCLUDE_DESCRIPTION');
    }
    if (localValue !== undefined && localValue !== null && localValue !== '') {
      return this.parseBoolean(localValue, 'UPDATE_INCLUDE_DESCRIPTION');
    }
    if (typeof configValue === 'boolean') {
      return configValue;
    }
    return true;
  }

  parseBoolean(value, variableName) {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = String(value).trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['false', '0', 'no', 'off'].includes(normalized)) {
      return false;
    }
    throw new Error(`${variableName} must be a boolean value`);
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

  parseDigest(digest) {
    if (!digest) {
      return {};
    }
    const match = /^(sha256|sha384|sha512):([a-fA-F0-9]+)$/.exec(digest);
    if (!match) {
      throw new Error(`Unsupported GitHub asset digest: ${digest}`);
    }
    const lengths = { sha256: 64, sha384: 96, sha512: 128 };
    if (match[2].length !== lengths[match[1]]) {
      throw new Error(`Invalid ${match[1]} GitHub asset digest`);
    }
    return { [match[1]]: match[2].toLowerCase() };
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

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

if (require.main === module) {
  const registrar = new UpdateReleaseRegistrar();
  registrar.run().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = UpdateReleaseRegistrar;
