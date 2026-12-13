const assert = require('node:assert/strict');
const test = require('node:test');
const UpdateServer = require('../../scripts/update-server');

test('HTTP server exposes public health and protects administrative routes', async (t) => {
  const store = {
    health: async () => {},
    close: async () => {}
  };
  const service = {
    getFeed: async () => '<updates></updates>\n',
    getChangelogFeed: async () => '<changelogs></changelogs>\n',
    listLicenses: async () => [],
    close: async () => {}
  };
  const server = new UpdateServer({
    config: {
      host: '127.0.0.1',
      port: 0,
      serviceApiToken: 'service-token',
      hashPepper: 'pepper',
      databaseUrl: 'unused'
    },
    store,
    githubClient: {},
    service,
    logger: { log() {}, warn() {}, error() {} }
  });
  const listener = server.start();
  t.after(() => server.stop());
  await new Promise((resolve) => listener.once('listening', resolve));
  const { port } = listener.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const live = await fetch(`${baseUrl}/health/live`);
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { status: 'ok' });

  const feed = await fetch(`${baseUrl}/joomla/example-extension/updates.xml`);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('content-type'), /application\/xml/);
  assert.equal(await feed.text(), '<updates></updates>\n');

  const changelog = await fetch(`${baseUrl}/joomla/example-extension/changelog.xml`);
  assert.equal(changelog.status, 200);
  assert.match(changelog.headers.get('content-type'), /application\/xml/);
  assert.equal(await changelog.text(), '<changelogs></changelogs>\n');

  const denied = await fetch(`${baseUrl}/api/v1/licenses`);
  assert.equal(denied.status, 401);
  assert.equal((await denied.json()).error, 'UNAUTHORIZED');

  const licenses = await fetch(`${baseUrl}/api/v1/licenses`, {
    headers: { Authorization: 'Bearer service-token' }
  });
  assert.equal(licenses.status, 200);
  assert.deepEqual(await licenses.json(), []);
});

test('download responses include the ZIP filename instead of the query string', async (t) => {
  const assetName = 'pkg_example-extension.v1.2.3.zip';
  const authorization = {
    extension: { id: 'extension-id' },
    release: { id: 'release-id' },
    license: { id: 'license-id' }
  };
  const store = {
    health: async () => {},
    recordDownload: async () => {},
    close: async () => {}
  };
  const service = {
    authorizeDownload: async () => authorization,
    download: async () => ({
      ...authorization,
      response: new Response('zip-content', {
        headers: { 'Content-Type': 'application/zip' }
      })
    })
  };
  const server = new UpdateServer({
    config: {
      host: '127.0.0.1',
      port: 0,
      serviceApiToken: 'service-token',
      hashPepper: 'pepper',
      databaseUrl: 'unused'
    },
    store,
    githubClient: {},
    service,
    logger: { log() {}, warn() {}, error() {} }
  });
  const listener = server.start();
  t.after(() => server.stop());
  await new Promise((resolve) => listener.once('listening', resolve));
  const { port } = listener.address();

  const response = await fetch(
    `http://127.0.0.1:${port}/joomla/example-extension/releases/1.2.3/${assetName}?download_key=example-key`
  );

  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get('content-disposition'),
    `attachment; filename="${assetName}"`
  );
  assert.equal(await response.text(), 'zip-content');
});
