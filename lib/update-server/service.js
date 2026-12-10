const crypto = require('crypto');
const {
  badRequest,
  conflict,
  forbidden,
  notFound
} = require('./errors');
const {
  generateDownloadKey,
  hashDownloadKey
} = require('./security');

class UpdateService {
  constructor({ config, store, githubClient }) {
    this.config = config;
    this.store = store;
    this.githubClient = githubClient;
  }

  async createOrUpdateExtension(input) {
    assertRequired(input, ['slug', 'name', 'element', 'extensionType', 'githubOwner', 'githubRepository']);
    assertSlug(input.slug, 'slug');
    assertSlug(input.element, 'element');
    if (!['component', 'module', 'plugin', 'package', 'library', 'template', 'file', 'language'].includes(input.extensionType)) {
      throw badRequest('Invalid extensionType');
    }
    return publicExtension(await this.store.upsertExtension(input));
  }

  async createOrUpdateRelease(slug, input) {
    assertRequired(input, ['version', 'assetName', 'assetId', 'releaseTag']);
    const extension = await this.getExtension(slug);
    if (!/^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/.test(input.version)) {
      throw badRequest('Invalid semantic version');
    }
    const assetId = Number(input.assetId);
    if (!Number.isSafeInteger(assetId) || assetId <= 0) {
      throw badRequest('assetId must be a positive integer');
    }
    const release = await this.store.upsertRelease(extension.id, {
      ...input,
      assetId,
      joomlaVersions: validateJoomlaVersions(input.joomlaVersions)
    });
    return publicRelease(release, extension);
  }

  async getFeed(slug) {
    const extension = await this.getExtension(slug);
    const releases = await this.store.listPublishedReleases(extension.id);
    return renderFeed(extension, releases, this.config.publicBaseUrl);
  }

  async authorizeDownload(slug, version, asset, key) {
    const extension = await this.getExtension(slug);
    const release = await this.store.getRelease(extension.id, version);
    if (!release || !release.published || release.withdrawn_at) {
      throw notFound('Release not found');
    }
    if (release.asset_name !== asset) {
      throw notFound('Release asset not found');
    }

    let license = null;
    if (extension.requires_license) {
      if (!key) {
        throw Object.assign(badRequest('download_key is required'), { status: 401, code: 'UNAUTHORIZED' });
      }
      license = await this.store.findLicenseByHash(
        hashDownloadKey(key, this.config.hashPepper)
      );
      if (!license
        || license.extension_id !== extension.id
        || license.status !== 'active'
        || (license.expires_at && new Date(license.expires_at) <= new Date())) {
        throw forbidden('The download key is invalid, expired, or revoked');
      }
    }
    return { extension, release, license };
  }

  async download(slug, version, asset, key) {
    const authorization = await this.authorizeDownload(slug, version, asset, key);
    const { extension, release } = authorization;
    const response = await this.githubClient.downloadAsset(
      extension.github_owner,
      extension.github_repository,
      release.asset_id
    );
    return { ...authorization, response };
  }

  async createLicense(input) {
    assertRequired(input, ['accountId', 'extension']);
    const extension = await this.getExtension(input.extension);
    const key = generateDownloadKey();
    try {
      const license = await this.store.createLicense({
        accountExternalId: input.accountId,
        email: input.email,
        extensionId: extension.id,
        tokenHash: hashDownloadKey(key, this.config.hashPepper),
        expiresAt: parseOptionalDate(input.expiresAt, 'expiresAt')
      });
      return { license: publicLicense(license, extension), downloadKey: key };
    } catch (error) {
      if (error.code === '23505') {
        throw conflict('A license already exists for this account and extension');
      }
      throw error;
    }
  }

  async listLicenses(filters) {
    return (await this.store.listLicenses(filters))
      .map((license) => publicLicense(license));
  }

  async getLicense(id) {
    const license = await this.requireLicense(id);
    return publicLicense(license);
  }

  async setLicenseExpiration(id, expiresAt) {
    await this.requireLicense(id);
    const expiration = parseOptionalDate(expiresAt, 'expiresAt', true);
    await this.store.setLicenseExpiration(id, expiration);
    return publicLicense(await this.requireLicense(id));
  }

  async setLicenseStatus(id, status, reason) {
    if (!['active', 'revoked'].includes(status)) {
      throw badRequest('status must be active or revoked');
    }
    await this.requireLicense(id);
    await this.store.setLicenseStatus(id, status, reason);
    return publicLicense(await this.requireLicense(id));
  }

  async rotateLicense(id) {
    await this.requireLicense(id);
    const key = generateDownloadKey();
    await this.store.rotateLicense(
      id,
      hashDownloadKey(key, this.config.hashPepper)
    );
    return { license: publicLicense(await this.requireLicense(id)), downloadKey: key };
  }

  async idempotent(scope, key, requestBody, operation) {
    if (!key) {
      return operation();
    }
    if (key.length > 200) {
      throw badRequest('Idempotency-Key is too long');
    }
    const requestHash = crypto.createHash('sha256')
      .update(JSON.stringify(requestBody))
      .digest('hex');
    const existing = await this.store.findIdempotent(scope, key);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        throw conflict('Idempotency-Key was already used with different content');
      }
      return { ...existing.response_body, replayed: true };
    }
    const result = await operation();
    await this.store.saveIdempotent(
      scope,
      key,
      requestHash,
      200,
      redactOneTimeSecrets(result)
    );
    return result;
  }

  async getExtension(slug) {
    if (!slug) {
      throw badRequest('Extension slug is required');
    }
    const extension = await this.store.getExtension(slug);
    if (!extension) {
      throw notFound('Extension not found');
    }
    return extension;
  }

  async requireLicense(id) {
    const license = await this.store.getLicense(id);
    if (!license) {
      throw notFound('License not found');
    }
    return license;
  }
}

function renderFeed(extension, releases, baseUrl) {
  const items = releases.map((release) => {
    const targets = (release.joomla_versions || ['4', '5', '6'])
      .map((version) => `        <targetplatform name="joomla" version="${escapeXml(version)}"/>`)
      .join('\n');
    const downloadUrl = `${baseUrl}/joomla/${encodeURIComponent(extension.slug)}/releases/${encodeURIComponent(release.version)}/${encodeURIComponent(release.asset_name)}`;
    return `    <update>
        <name>${escapeXml(extension.name)}</name>
        <description>${escapeXml(release.description || '')}</description>
        <element>${escapeXml(extension.element)}</element>
        <type>${escapeXml(extension.extension_type)}</type>
        <client>${escapeXml(extension.client)}</client>
        <folder>${escapeXml(extension.folder || '')}</folder>
        <version>${escapeXml(release.version)}</version>
        <downloads>
            <downloadurl type="full" format="zip">${escapeXml(downloadUrl)}</downloadurl>
        </downloads>
${targets}
    </update>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<updates>\n${items.join('\n')}\n</updates>\n`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function publicExtension(extension) {
  return {
    id: extension.id,
    slug: extension.slug,
    name: extension.name,
    element: extension.element,
    extensionType: extension.extension_type,
    client: extension.client,
    folder: extension.folder,
    githubOwner: extension.github_owner,
    githubRepository: extension.github_repository,
    requiresLicense: extension.requires_license,
    active: extension.active
  };
}

function publicRelease(release, extension) {
  return {
    id: release.id,
    extension: extension.slug,
    version: release.version,
    assetName: release.asset_name,
    assetId: String(release.asset_id),
    releaseTag: release.release_tag,
    description: release.description,
    joomlaVersions: release.joomla_versions,
    publishedAt: release.published_at
  };
}

function publicLicense(license, extension) {
  return {
    id: license.id,
    accountId: license.account_external_id,
    extension: extension ? extension.slug : license.extension_slug,
    status: license.status,
    expiresAt: license.expires_at,
    revokedAt: license.revoked_at,
    createdAt: license.created_at,
    updatedAt: license.updated_at
  };
}

function assertRequired(input, fields) {
  for (const field of fields) {
    if (input[field] === undefined || input[field] === null || input[field] === '') {
      throw badRequest(`${field} is required`);
    }
  }
}

function assertSlug(value, field) {
  if (!/^[a-z0-9][a-z0-9_.-]*$/.test(value)) {
    throw badRequest(`Invalid ${field}`);
  }
}

function parseOptionalDate(value, field, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw badRequest(`${field} is required`);
    }
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw badRequest(`Invalid ${field}`);
  }
  return date;
}

function validateJoomlaVersions(versions = ['4', '5', '6']) {
  if (!Array.isArray(versions) || versions.length === 0) {
    throw badRequest('joomlaVersions must be a non-empty array');
  }
  if (versions.some((version) => !/^(?:3|4|5|6)(?:\.\d+)?$/.test(String(version)))) {
    throw badRequest('Unsupported Joomla version');
  }
  return versions.map(String);
}

function redactOneTimeSecrets(value) {
  if (!value || typeof value !== 'object') {
    return value;
  }
  const redacted = { ...value };
  delete redacted.downloadKey;
  return redacted;
}

module.exports = { UpdateService, renderFeed, escapeXml, publicLicense };
