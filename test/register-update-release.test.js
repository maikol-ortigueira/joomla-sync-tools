const assert = require('node:assert/strict');
const test = require('node:test');
const UpdateReleaseRegistrar = require('../scripts/register-update-release');

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

test('registers the package asset and verifies the generated feed', async () => {
  const requests = [];
  const fetch = async (url, options = {}) => {
    requests.push({ url, options });
    if (url.includes('api.github.com')) {
      return jsonResponse({
        body: 'Release notes',
        published_at: '2030-01-01T00:00:00Z',
        assets: [
          { id: 10, name: 'com_example.v1.2.3.zip' },
          { id: 20, name: 'pkg_example-extension.v1.2.3.zip' }
        ]
      });
    }
    if (url.endsWith('/releases')) {
      return jsonResponse({
        extension: 'example-extension',
        version: '1.2.3'
      }, 201);
    }
    return new Response(
      '<updates><update><version>1.2.3</version></update></updates>',
      { status: 200 }
    );
  };
  const registrar = new UpdateReleaseRegistrar({
    UPDATES_SERVER_URL: 'https://updates.example.com/',
    UPDATES_SERVER_API_TOKEN: 'service-token',
    UPDATES_EXTENSION_SLUG: 'example-extension',
    GITHUB_REPOSITORY: 'example-owner/example-repository',
    GITHUB_TOKEN: 'github-token',
    GITHUB_REF: 'refs/tags/v1.2.3'
  }, fetch);

  const result = await registrar.registerRelease();
  await registrar.verifyFeed();

  assert.equal(result.asset.id, 20);
  assert.equal(
    requests[1].url,
    'https://updates.example.com/api/v1/extensions/example-extension/releases'
  );
  assert.equal(requests[1].options.headers['Idempotency-Key'], 'example-extension-v1.2.3');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer service-token');
});

test('fails instead of selecting an ambiguous asset', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.2.3',
    UPDATES_EXTENSION_SLUG: 'example-extension'
  }, async () => {});

  assert.throws(
    () => registrar.selectAsset({
      assets: [
        { id: 10, name: 'pkg_example-extension.v1.2.3.zip' },
        { id: 20, name: 'packages/pkg_example-extension.v1.2.3.zip' }
      ]
    }),
    /found 2/
  );
});

test('selects the package from the slug and tag', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.2.3',
    UPDATES_EXTENSION_SLUG: 'example-extension'
  }, async () => {});

  assert.equal(registrar.selectAsset({
    assets: [
      { id: 10, name: 'pkg_one.v1.2.3.zip' },
      { id: 20, name: 'packages/pkg_example-extension.v1.2.3.zip' }
    ]
  }).id, 20);
});

test('selects a package whose original directory became a name prefix', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.2.3',
    UPDATES_EXTENSION_SLUG: 'example-extension'
  }, async () => {});

  assert.equal(registrar.selectAsset({
    assets: [
      { id: 20, name: 'packages.pkg_example-extension.v1.2.3.zip' }
    ]
  }).id, 20);
});

test('uses configured Joomla versions or the default', () => {
  const configured = new UpdateReleaseRegistrar({
    JOOMLA_UPDATE_VERSIONS: '4, 5'
  }, async () => {});
  const fallback = new UpdateReleaseRegistrar({}, async () => {});

  assert.deepEqual(configured.joomlaVersions, ['4', '5']);
  assert.deepEqual(fallback.joomlaVersions, ['4', '5', '6']);
});
