const { Pool } = require('pg');

class UpdateStore {
  constructor(databaseUrl) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async close() {
    await this.pool.end();
  }

  async health() {
    await this.pool.query('SELECT 1');
  }

  async getExtension(slug) {
    const { rows } = await this.pool.query(
      'SELECT * FROM extensions WHERE slug = $1 AND active = TRUE',
      [slug]
    );
    return rows[0] || null;
  }

  async upsertExtension(extension) {
    const values = [
      extension.slug,
      extension.name,
      extension.element,
      extension.extensionType,
      extension.client || 'site',
      extension.folder || '',
      extension.githubOwner,
      extension.githubRepository,
      extension.requiresLicense !== false
    ];
    const { rows } = await this.pool.query(
      `INSERT INTO extensions
        (slug, name, element, extension_type, client, folder, github_owner, github_repository, requires_license)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        element = EXCLUDED.element,
        extension_type = EXCLUDED.extension_type,
        client = EXCLUDED.client,
        folder = EXCLUDED.folder,
        github_owner = EXCLUDED.github_owner,
        github_repository = EXCLUDED.github_repository,
        requires_license = EXCLUDED.requires_license,
        active = TRUE,
        updated_at = NOW()
       RETURNING *`,
      values
    );
    return rows[0];
  }

  async listPublishedReleases(extensionId) {
    const { rows } = await this.pool.query(
      `SELECT * FROM releases
       WHERE extension_id = $1 AND published = TRUE AND withdrawn_at IS NULL
       ORDER BY published_at DESC, created_at DESC`,
      [extensionId]
    );
    return rows;
  }

  async getRelease(extensionId, version) {
    const { rows } = await this.pool.query(
      'SELECT * FROM releases WHERE extension_id = $1 AND version = $2',
      [extensionId, version]
    );
    return rows[0] || null;
  }

  async upsertRelease(extensionId, release) {
    const { rows } = await this.pool.query(
      `INSERT INTO releases
        (extension_id, version, asset_name, asset_id, release_tag, description, joomla_versions, published_at, sha256, sha384, sha512, length_bytes, stability, php_minimum, info_url, info_url_title, changelog, asset_download_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       ON CONFLICT (extension_id, version) DO UPDATE SET
        asset_name = EXCLUDED.asset_name,
        asset_id = EXCLUDED.asset_id,
        release_tag = EXCLUDED.release_tag,
        description = EXCLUDED.description,
        joomla_versions = EXCLUDED.joomla_versions,
        published_at = EXCLUDED.published_at,
        sha256 = EXCLUDED.sha256,
        sha384 = EXCLUDED.sha384,
        sha512 = EXCLUDED.sha512,
        length_bytes = EXCLUDED.length_bytes,
        stability = EXCLUDED.stability,
        php_minimum = EXCLUDED.php_minimum,
        info_url = EXCLUDED.info_url,
        info_url_title = EXCLUDED.info_url_title,
        changelog = EXCLUDED.changelog,
        asset_download_url = EXCLUDED.asset_download_url,
        published = TRUE,
        withdrawn_at = NULL
       RETURNING *`,
      [
        extensionId,
        release.version,
        release.assetName,
        release.assetId,
        release.releaseTag,
        release.description || '',
        release.joomlaVersions || ['4', '5', '6'],
        release.publishedAt || new Date(),
        release.sha256 || null,
        release.sha384 || null,
        release.sha512 || null,
        release.lengthBytes || null,
        release.stability || 'stable',
        release.phpMinimum || null,
        release.infoUrl || null,
        release.infoUrlTitle || null,
        release.changelog || null,
        release.assetDownloadUrl || null
      ]
    );
    return rows[0];
  }

  async findLicenseByHash(tokenHash) {
    const { rows } = await this.pool.query(
      `SELECT l.*, e.slug AS extension_slug, a.external_id AS account_external_id
       FROM licenses l
       JOIN extensions e ON e.id = l.extension_id
       JOIN accounts a ON a.id = l.account_id
       WHERE l.token_hash = $1`,
      [tokenHash]
    );
    return rows[0] || null;
  }

  async getLicense(id) {
    const { rows } = await this.pool.query(
      `SELECT l.*, e.slug AS extension_slug, a.external_id AS account_external_id
       FROM licenses l
       JOIN extensions e ON e.id = l.extension_id
       JOIN accounts a ON a.id = l.account_id
       WHERE l.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async listLicenses(filters = {}) {
    const conditions = [];
    const values = [];
    if (filters.accountId) {
      values.push(filters.accountId);
      conditions.push(`a.external_id = $${values.length}`);
    }
    if (filters.extension) {
      values.push(filters.extension);
      conditions.push(`e.slug = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query(
      `SELECT l.*, e.slug AS extension_slug, a.external_id AS account_external_id
       FROM licenses l
       JOIN extensions e ON e.id = l.extension_id
       JOIN accounts a ON a.id = l.account_id
       ${where}
       ORDER BY l.created_at DESC`,
      values
    );
    return rows;
  }

  async createLicense({ accountExternalId, email, extensionId, tokenHash, expiresAt }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const accountResult = await client.query(
        `INSERT INTO accounts (external_id, email)
         VALUES ($1, $2)
         ON CONFLICT (external_id) DO UPDATE SET email = COALESCE(EXCLUDED.email, accounts.email)
         RETURNING *`,
        [accountExternalId, email || null]
      );
      const { rows } = await client.query(
        `INSERT INTO licenses (account_id, extension_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [accountResult.rows[0].id, extensionId, tokenHash, expiresAt || null]
      );
      await client.query('COMMIT');
      return { ...rows[0], account_external_id: accountExternalId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async setLicenseExpiration(id, expiresAt) {
    const { rows } = await this.pool.query(
      `UPDATE licenses
       SET expires_at = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, expiresAt]
    );
    return rows[0] || null;
  }

  async setLicenseStatus(id, status, reason) {
    const { rows } = await this.pool.query(
      `UPDATE licenses
       SET status = $2,
           revoked_at = CASE WHEN $2 = 'revoked' THEN NOW() ELSE NULL END,
           revocation_reason = CASE WHEN $2 = 'revoked' THEN $3 ELSE NULL END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, status, reason || null]
    );
    return rows[0] || null;
  }

  async rotateLicense(id, tokenHash) {
    const { rows } = await this.pool.query(
      `UPDATE licenses SET token_hash = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, tokenHash]
    );
    return rows[0] || null;
  }

  async recordDownload({ licenseId, extensionId, releaseId, outcome, ipHash }) {
    await this.pool.query(
      `INSERT INTO download_attempts
        (license_id, extension_id, release_id, outcome, ip_hash)
       VALUES ($1, $2, $3, $4, $5)`,
      [licenseId || null, extensionId || null, releaseId || null, outcome, ipHash]
    );
  }

  async findIdempotent(scope, key) {
    const { rows } = await this.pool.query(
      'SELECT * FROM idempotency_records WHERE scope = $1 AND key = $2',
      [scope, key]
    );
    return rows[0] || null;
  }

  async saveIdempotent(scope, key, requestHash, status, body) {
    await this.pool.query(
      `INSERT INTO idempotency_records (scope, key, request_hash, response_status, response_body)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (scope, key) DO NOTHING`,
      [scope, key, requestHash, status, body]
    );
  }
}

module.exports = UpdateStore;
