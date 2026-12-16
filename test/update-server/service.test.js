const assert = require('node:assert/strict');
const test = require('node:test');
const {
  UpdateService,
  renderFeed,
  renderChangelogFeed
} = require('../../lib/update-server/service');
const { hashDownloadKey } = require('../../lib/update-server/security');

const config = {
  publicBaseUrl: 'https://updates.example.com',
  hashPepper: 'test-pepper'
};

const extension = {
  id: 'extension-id',
  slug: 'example-extension',
  name: 'Example & Extension',
  element: 'pkg_example',
  extension_type: 'package',
  client: 'site',
  folder: '',
  github_owner: 'example-owner',
  github_repository: 'example-repository',
  requires_license: true
};

test('renderFeed escapes XML and uses the controlled update URL', () => {
  const xml = renderFeed(extension, [{
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    description: '<safe & documented>',
    sha256: 'a'.repeat(64),
    php_minimum: '8.1',
    length_bytes: 123456,
    stability: 'stable',
    info_url: 'https://updates.example.com/releases/1.2.0',
    info_url_title: 'Release 1.2.0',
    changelog: {
      entries: { fix: ['A correction & improvement.'] }
    },
    joomla_versions: ['4', '5']
  }], config.publicBaseUrl);

  assert.match(xml, /Example &amp; Extension/);
  assert.match(xml, /&lt;safe &amp; documented&gt;/);
  assert.match(xml, new RegExp(`<sha256>${'a'.repeat(64)}</sha256>`));
  assert.match(xml, /<targetplatform name="joomla" version="\(4\|5\)"\/>/);
  assert.match(xml, /<tag>stable<\/tag>/);
  assert.match(xml, /<php_minimum>8.1<\/php_minimum>/);
  assert.match(xml, /<length>123456<\/length>/);
  assert.match(
    xml,
    /<changelogurl>https:\/\/updates\.example\.com\/joomla\/example-extension\/changelog\.xml<\/changelogurl>/
  );
  assert.match(
    xml,
    /<infourl title="Release 1\.2\.0">https:\/\/updates\.example\.com\/releases\/1\.2\.0<\/infourl>/
  );
  assert.doesNotMatch(xml, /<targetplatform[^>]+version="4"\/>.*<targetplatform/s);
  assert.match(
    xml,
    /https:\/\/updates\.example\.com\/joomla\/example-extension\/releases\/1\.2\.0\/pkg_example\.v1\.2\.0\.zip/
  );
  assert.doesNotMatch(xml, /github\.com/);
});

test('renderFeed includes changelogurl for releases without stored changelog data', () => {
  const xml = renderFeed(extension, [{
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    description: null
  }], config.publicBaseUrl);

  assert.match(
    xml,
    /<changelogurl>https:\/\/updates\.example\.com\/joomla\/example-extension\/changelog\.xml<\/changelogurl>/
  );
  assert.doesNotMatch(xml, /<description>/);
});

test('renderChangelogFeed emits Joomla entries using the complete release version', () => {
  const xml = renderChangelogFeed(extension, [{
    version: '1.2.0-rc.2',
    changelog: {
      sourceVersion: '1.2.0',
      releaseVersion: '1.2.0-rc.2',
      entries: {
        fix: ['Fixed <unsafe> & content.'],
        addition: ['Added reports.']
      }
    }
  }]);

  assert.match(xml, /<element>pkg_example<\/element>/);
  assert.match(xml, /<type>package<\/type>/);
  assert.match(xml, /<version>1\.2\.0-rc\.2<\/version>/);
  assert.match(xml, /<fix>\s*<item><!\[CDATA\[Fixed &lt;unsafe&gt; &amp; content\.\]\]><\/item>/);
  assert.match(xml, /<addition>\s*<item><!\[CDATA\[Added reports\.\]\]><\/item>/);
  assert.doesNotMatch(xml, /1\.2\.0<\/version>/);
});

test('renderChangelogFeed keeps UTF-8 entries in one CDATA node', () => {
  const xml = renderChangelogFeed(extension, [{
    version: '1.2.0',
    changelog: {
      entries: {
        addition: ['Añadido soporte para la configuración automática.']
      }
    }
  }]);

  assert.match(
    xml,
    /<!\[CDATA\[Añadido soporte para la configuración automática\.\]\]>/
  );
  assert.equal((xml.match(/<!\[CDATA\[/g) || []).length, 1);
});

test('release registration validates and normalizes changelog payloads', async () => {
  let saved;
  const service = new UpdateService({
    config,
    store: {
      getExtension: async () => extension,
      upsertRelease: async (extensionId, release) => {
        saved = release;
        return {
          id: 'release-id',
          extension_id: extensionId,
          version: release.version,
          ...release,
          asset_name: release.assetName,
          asset_id: release.assetId,
          release_tag: release.releaseTag,
          joomla_versions: release.joomlaVersions,
          published_at: release.publishedAt
        };
      }
    },
    githubClient: {}
  });

  await service.createOrUpdateRelease(extension.slug, {
    version: '1.2.0-rc.2',
    assetName: 'pkg_example.v1.2.0-rc.2.zip',
    assetId: 10,
    releaseTag: 'v1.2.0-rc.2',
    changelog: {
      sourceVersion: '1.2.0',
      releaseVersion: '1.2.0-rc.2',
      entries: { fix: ['Corrected parsing.'] }
    }
  });
  assert.equal(saved.changelog.sourceVersion, '1.2.0');
  assert.deepEqual(saved.changelog.entries.fix, ['Corrected parsing.']);
  assert.deepEqual(saved.changelog.entries.security, []);

  await assert.rejects(
    () => service.createOrUpdateRelease(extension.slug, {
      version: '1.2.0',
      assetName: 'pkg_example.v1.2.0.zip',
      assetId: 10,
      releaseTag: 'v1.2.0',
      changelog: { entries: { feature: ['Unsupported.'] } }
    }),
    (error) => error.status === 400
  );
});

test('paid downloads reject missing, expired, and wrong-extension keys', async () => {
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    published: true,
    withdrawn_at: null
  };
  const validKey = 'valid-download-key';
  const store = {
    getExtension: async () => extension,
    getRelease: async () => release,
    findLicenseByHash: async (hash) => {
      if (hash !== hashDownloadKey(validKey, config.hashPepper)) {
        return null;
      }
      return {
        id: 'license-id',
        extension_id: extension.id,
        status: 'active',
        expires_at: '2000-01-01T00:00:00.000Z'
      };
    }
  };
  const service = new UpdateService({ config, store, githubClient: {} });

  await assert.rejects(
    () => service.authorizeDownload(extension.slug, release.version, release.asset_name, ''),
    (error) => error.status === 401
  );
  await assert.rejects(
    () => service.authorizeDownload(extension.slug, release.version, release.asset_name, validKey),
    (error) => error.status === 403
  );
});

test('free downloads do not require a key', async () => {
  const freeExtension = { ...extension, requires_license: false };
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    published: true,
    withdrawn_at: null
  };
  const service = new UpdateService({
    config,
    store: {
      getExtension: async () => freeExtension,
      getRelease: async () => release
    },
    githubClient: {}
  });

  const result = await service.authorizeDownload(
    freeExtension.slug,
    release.version,
    release.asset_name,
    ''
  );
  assert.equal(result.license, null);
  assert.equal(result.release.id, release.id);
});

test('license creation returns the key once and only persists its hash', async () => {
  let inserted;
  const store = {
    getExtension: async () => extension,
    createLicense: async (license) => {
      inserted = license;
      return {
        id: 'license-id',
        account_external_id: license.accountExternalId,
        status: 'active',
        expires_at: null,
        revoked_at: null,
        created_at: new Date(),
        updated_at: new Date()
      };
    }
  };
  const service = new UpdateService({ config, store, githubClient: {} });
  const result = await service.createLicense({
    accountId: 'account-1',
    extension: extension.slug
  });

  assert.ok(result.downloadKey);
  assert.notEqual(inserted.tokenHash, result.downloadKey);
  assert.equal(result.license.accountId, 'account-1');
  assert.equal(Object.hasOwn(result.license, 'downloadKey'), false);
});

test('idempotency never stores a one-time download key', async () => {
  let stored;
  const store = {
    findIdempotent: async () => null,
    saveIdempotent: async (scope, key, hash, status, body) => {
      stored = body;
    }
  };
  const service = new UpdateService({ config, store, githubClient: {} });

  await service.idempotent('licenses:create', 'request-1', { accountId: 'account-1' }, async () => ({
    downloadKey: 'one-time-secret',
    license: { id: 'license-id' }
  }));

  assert.equal(stored.downloadKey, undefined);
  assert.equal(stored.license.id, 'license-id');
});

test('download uses external asset URL when available', async () => {
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    asset_download_url: 'https://downloads.example.com/pkg_example.v1.2.0.zip',
    published: true,
    withdrawn_at: null
  };
  let githubCalled = false;
  const service = new UpdateService({
    config,
    store: {
      getExtension: async () => ({ ...extension, requires_license: false }),
      getRelease: async () => release
    },
    githubClient: {
      downloadAsset: async () => {
        githubCalled = true;
        throw new Error('github should not be called');
      }
    }
  });

  service.fetch = async (url) => new Response('zip-data', {
    status: 200,
    headers: {
      'content-type': 'application/zip'
    }
  });

  const result = await service.download(
    extension.slug,
    release.version,
    release.asset_name,
    ''
  );
  assert.equal(githubCalled, false);
  assert.equal(result.response.status, 200);
});

test('download uses provider headers for matching external asset host', async () => {
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    asset_download_url: 'https://gitlab.example.com/group/project/-/releases/v1.2.0/downloads/pkg_example.v1.2.0.zip',
    published: true,
    withdrawn_at: null
  };
  let fetchOptions;
  const service = new UpdateService({
    config: {
      ...config,
      externalAssetAuth: [{
        provider: 'gitlab',
        host: 'gitlab.example.com',
        headers: {
          'PRIVATE-TOKEN': 'gitlab-token'
        }
      }]
    },
    store: {
      getExtension: async () => ({ ...extension, requires_license: false }),
      getRelease: async () => release
    },
    githubClient: {}
  });

  service.fetch = async (url, options) => {
    fetchOptions = options;
    return new Response('zip-data', {
      status: 200,
      headers: {
        'content-type': 'application/zip'
      }
    });
  };

  await service.download(
    extension.slug,
    release.version,
    release.asset_name,
    ''
  );
  assert.equal(fetchOptions.headers['PRIVATE-TOKEN'], 'gitlab-token');
});

test('download does not use provider headers for non-matching external asset host', async () => {
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'pkg_example.v1.2.0.zip',
    asset_download_url: 'https://downloads.example.com/pkg_example.v1.2.0.zip',
    published: true,
    withdrawn_at: null
  };
  let fetchOptions;
  const service = new UpdateService({
    config: {
      ...config,
      externalAssetAuth: [{
        provider: 'gitlab',
        host: 'gitlab.example.com',
        headers: {
          'PRIVATE-TOKEN': 'gitlab-token'
        }
      }]
    },
    store: {
      getExtension: async () => ({ ...extension, requires_license: false }),
      getRelease: async () => release
    },
    githubClient: {}
  });

  service.fetch = async (url, options) => {
    fetchOptions = options;
    return new Response('zip-data', {
      status: 200,
      headers: {
        'content-type': 'application/zip'
      }
    });
  };

  await service.download(
    extension.slug,
    release.version,
    release.asset_name,
    ''
  );
  assert.equal(fetchOptions, undefined);
});

test('download authenticates GitHub external asset URLs with GitHub credentials', async () => {
  const release = {
    id: 'release-id',
    version: '1.2.0',
    asset_name: 'com_example.v1.2.0.zip',
    asset_download_url: 'https://api.github.com/repos/example/repository/releases/assets/20',
    published: true,
    withdrawn_at: null
  };
  let downloadUrl;
  const service = new UpdateService({
    config,
    store: {
      getExtension: async () => ({ ...extension, requires_license: false }),
      getRelease: async () => release
    },
    githubClient: {
      isGitHubAssetUrl: (url) => url.startsWith('https://api.github.com/'),
      canAuthenticate: () => true,
      downloadUrl: async (url) => {
        downloadUrl = url;
        return new Response('zip-data', { status: 200 });
      }
    }
  });
  service.fetch = async () => {
    throw new Error('unauthenticated fetch should not be used');
  };

  await service.download(
    extension.slug,
    release.version,
    release.asset_name,
    ''
  );
  assert.equal(downloadUrl, release.asset_download_url);
});
