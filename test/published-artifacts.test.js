const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  buildPublishedArtifacts,
  writePublishedArtifacts
} = require('../lib/release/published-artifacts');

test('builds and writes published artifacts map', () => {
  const data = buildPublishedArtifacts({
    provider: 'github',
    tag: 'v1.0.0',
    release: { html_url: 'https://example.test/release' },
    uploadedAssets: [
      {
        local: { name: 'components/com_demo.v1.0.0.zip', size: 10 },
        remote: {
          id: 10,
          digest: `sha256:${'a'.repeat(64)}`,
          url: 'https://api.github.com/repos/example/demo/releases/assets/10',
          browser_download_url: 'https://example.test/com_demo.v1.0.0.zip'
        }
      }
    ]
  });

  assert.equal(data.provider, 'github');
  assert.equal(data.artifacts[0].relativePath, 'components/com_demo.v1.0.0.zip');
  assert.equal(
    data.artifacts[0].downloadUrl,
    'https://api.github.com/repos/example/demo/releases/assets/10'
  );
  assert.equal(data.artifacts[0].id, 10);
  assert.equal(data.artifacts[0].digest, `sha256:${'a'.repeat(64)}`);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'published-artifacts-'));
  try {
    const filePath = path.join(root, 'releases', 'published-artifacts.json');
    writePublishedArtifacts(filePath, data);
    const saved = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.equal(saved.tag, 'v1.0.0');
    assert.equal(saved.artifacts.length, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
