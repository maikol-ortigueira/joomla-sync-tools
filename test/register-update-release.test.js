const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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
          {
            id: 20,
            name: 'pkg_example-extension.v1.2.3.zip',
            size: 123456,
            digest: `sha256:${'a'.repeat(64)}`
          }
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
  assert.match(
    requests[1].options.headers['Idempotency-Key'],
    /^example-extension-v1\.2\.3-20-payload-[a-f0-9]{12}$/
  );
  assert.equal(requests[1].options.headers.Authorization, 'Bearer service-token');
  assert.equal(
    JSON.parse(requests[1].options.body).sha256,
    'a'.repeat(64)
  );
  assert.equal(JSON.parse(requests[1].options.body).lengthBytes, 123456);
  assert.equal(JSON.parse(requests[1].options.body).stability, 'stable');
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

test('resolves release version from manifest before release config and tag', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-version-'));
  try {
    const extensionDir = path.join(workspace, 'modules', 'site', 'mod_example');
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(path.join(extensionDir, 'mod_example.xml'), [
      '<extension type="module">',
      '<version>0.1.0-dev.01</version>',
      '</extension>'
    ].join(''));
    fs.writeFileSync(path.join(extensionDir, 'release-config.json'), JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example',
        extensionType: 'module'
      },
      release: { version: '0.2.0' }
    }));

    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATES_CONFIG_FILE: 'modules/site/mod_example/release-config.json',
      GITHUB_REF: 'refs/tags/v0.6.0-dev.04'
    }, async () => {});

    assert.equal(registrar.getVersion(), '0.1.0-dev.01');
    assert.equal(registrar.expectedAssetName(), 'mod_example.v0.1.0-dev.01.zip');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('uses release-config version when manifest has a wildcard', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-version-'));
  try {
    const extensionDir = path.join(workspace, 'components', 'com_example');
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(path.join(extensionDir, 'com_example.xml'), [
      '<extension type="component">',
      '<version>{version}</version>',
      '</extension>'
    ].join(''));
    fs.writeFileSync(path.join(extensionDir, 'release-config.json'), JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example',
        extensionType: 'component'
      },
      release: { version: '0.2.0' }
    }));

    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATES_CONFIG_FILE: 'components/com_example/release-config.json',
      GITHUB_REF: 'refs/tags/v0.6.0-dev.04'
    }, async () => {});

    assert.equal(registrar.getVersion(), '0.2.0');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('does not duplicate a module prefix in the asset name', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v0.6.0-dev.04',
    UPDATES_EXTENSION_SLUG: 'mod_abrcrm_lead',
    UPDATES_EXTENSION_TYPE: 'module'
  }, async () => {});

  assert.equal(registrar.expectedAssetName(), 'mod_abrcrm_lead.v0.6.0-dev.04.zip');
});

test('selects a component asset when extensionType is component', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v0.6.0-dev.01',
    UPDATES_EXTENSION_SLUG: 'abrcrm',
    UPDATES_EXTENSION_TYPE: 'component'
  }, async () => {});

  assert.equal(registrar.expectedAssetName(), 'com_abrcrm.v0.6.0-dev.01.zip');
  assert.equal(registrar.selectAsset({
    assets: [
      { id: 10, name: 'pkg_abrcrm.v0.6.0-dev.01.zip' },
      { id: 20, name: 'components/com_abrcrm.v0.6.0-dev.01.zip' }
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

test('supports release metadata without requiring workflow variables', () => {
  const registrar = new UpdateReleaseRegistrar({
    PHP_MINIMUM: '8.1',
    UPDATE_STABILITY: 'beta',
    UPDATE_INFO_URL: 'https://updates.example.com/releases/{version}',
    UPDATE_INFO_URL_TITLE: 'Release {version}'
  }, async () => {});

  assert.equal(registrar.phpMinimum, '8.1');
  assert.equal(registrar.stability, 'beta');
  assert.equal(registrar.infoUrlTemplate, 'https://updates.example.com/releases/{version}');
});

test('auto-detects stability from release tags', () => {
  const detect = (tag) => new UpdateReleaseRegistrar(
    { GITHUB_REF: `refs/tags/${tag}` },
    async () => {}
  ).detectStabilityFromTag();

  assert.equal(detect('v1.6.8-rc.1'), 'rc');
  assert.equal(detect('v1.6.8-RC.2'), 'rc');
  assert.equal(detect('v1.6.8-rc1'), 'rc');
  assert.equal(detect('v1.6.8-beta.2'), 'beta');
  assert.equal(detect('v1.6.8-b.2'), 'beta');
  assert.equal(detect('v1.6.8-alpha.1'), 'alpha');
  assert.equal(detect('v1.6.8-a.1'), 'alpha');
  assert.equal(detect('v1.6.8-dev.1'), 'dev');
  assert.equal(detect('dev-feature-xyz'), 'dev');
  assert.equal(detect('v1.6.8'), 'stable');
});

test('uses the manual stability override instead of tag detection', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.6.8-rc.1',
    UPDATE_STABILITY: ' ALPHA '
  }, async () => {});

  assert.equal(registrar.stabilityOverride, 'alpha');
  assert.equal(registrar.resolveStability(), 'alpha');
});

test('rejects unsupported manual stability values', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.6.8',
    UPDATE_STABILITY: 'preview'
  }, async () => {});

  assert.throws(() => registrar.resolveStability(), /Invalid UPDATE_STABILITY/);
});

test('uses extensionElement for the asset name and extensionSlug for API endpoints', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-element-workspace-'));
  try {
    const extensionDir = path.join(workspace, 'packages', 'example-extension');
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(
      path.join(extensionDir, 'release-config.json'),
      JSON.stringify({
        updateServer: {
          url: 'https://updates.example.com',
          extensionSlug: 'example-extension',
          extensionElement: 'pkg_example',
          extensionType: 'package'
        }
      }, null, 2)
    );

    const requests = [];
    const registrar = new UpdateReleaseRegistrar({
      UPDATES_SERVER_API_TOKEN: 'service-token',
      GITHUB_REPOSITORY: 'example-owner/example-repository',
      GITHUB_TOKEN: 'github-token',
      GITHUB_REF: 'refs/tags/v1.2.3',
      PROJECT_WORKSPACE: workspace
    }, async (url, options = {}) => {
      requests.push({ url, options });
      if (url.includes('api.github.com')) {
        return jsonResponse({
          assets: [
            { id: 10, name: 'pkg_example-extension.v1.2.3.zip' },
            { id: 20, name: 'pkg_example.v1.2.3.zip' }
          ]
        });
      }
      return jsonResponse({ extension: 'example-extension', version: '1.2.3' }, 201);
    });

    assert.equal(registrar.extensionElement, 'pkg_example');
    assert.equal(registrar.expectedAssetName(), 'pkg_example.v1.2.3.zip');
    const result = await registrar.registerRelease();
    assert.equal(result.asset.id, 20);
    assert.equal(
      requests[1].url,
      'https://updates.example.com/api/v1/extensions/example-extension/releases'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('uses UPDATES_EXTENSION_ELEMENT to select plugin assets', () => {
  const registrar = new UpdateReleaseRegistrar({
    GITHUB_REF: 'refs/tags/v1.2.3',
    UPDATES_EXTENSION_SLUG: 'example-plugin',
    UPDATES_EXTENSION_ELEMENT: 'plg_system_example',
    UPDATES_EXTENSION_TYPE: 'plugin'
  }, async () => {});

  assert.equal(registrar.expectedAssetName(), 'plg_system_example.v1.2.3.zip');
  assert.equal(registrar.selectAsset({
    assets: [
      { id: 10, name: 'pkg_system_example.v1.2.3.zip' },
      { id: 20, name: 'plg_system_example.v1.2.3.zip' }
    ]
  }).id, 20);
});

test('registers an extension-local changelog and changes idempotency with its content', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-workspace-'));
  try {
    const extensionDir = path.join(workspace, 'packages', 'example-extension');
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(
      path.join(extensionDir, 'changelog.md'),
      '## 1.2.3\n### Fix\n- Corrected registration.\n'
    );
    let payload;
    let idempotencyKey;
    const registrar = new UpdateReleaseRegistrar({
      UPDATES_SERVER_URL: 'https://updates.example.com',
      UPDATES_SERVER_API_TOKEN: 'service-token',
      UPDATES_EXTENSION_SLUG: 'example-extension',
      GITHUB_REPOSITORY: 'example-owner/example-repository',
      GITHUB_TOKEN: 'github-token',
      GITHUB_REF: 'refs/tags/v1.2.3-rc.1',
      PROJECT_WORKSPACE: workspace
    }, async (url, options = {}) => {
      if (url.includes('api.github.com')) {
        return jsonResponse({
          assets: [{
            id: 20,
            name: 'pkg_example-extension.v1.2.3-rc.1.zip',
            size: 123
          }]
        });
      }
      payload = JSON.parse(options.body);
      idempotencyKey = options.headers['Idempotency-Key'];
      return jsonResponse({ extension: 'example-extension', version: '1.2.3-rc.1' }, 201);
    });

    await registrar.registerRelease();

    assert.equal(payload.changelog.sourceVersion, '1.2.3');
    assert.equal(payload.changelog.releaseVersion, '1.2.3-rc.1');
    assert.deepEqual(payload.changelog.entries.fix, ['Corrected registration.']);
    assert.match(idempotencyKey, /-payload-[a-f0-9]{12}$/);
    const previousKey = idempotencyKey;
    fs.writeFileSync(
      path.join(extensionDir, 'changelog.md'),
      '## 1.2.3\n### Fix\n- Corrected registration again.\n'
    );
    assert.notEqual(
      registrar.payloadIdempotencyKey(20, {
        version: '1.2.3-rc.1',
        changelog: registrar.getChangelog()
      }),
      previousKey
    );
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('loads non-sensitive release settings from release-config.json', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-config-workspace-'));
  try {
    const extensionDir = path.join(workspace, 'packages', 'example-extension');
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(
      path.join(extensionDir, 'release-config.json'),
      JSON.stringify({
        updateServer: {
          url: 'https://updates.example.com',
          extensionSlug: 'example-extension',
          extensionType: 'package'
        },
        release: {
          joomlaVersions: ['5', '6'],
          phpMinimum: '8.2',
          includeDescription: false,
          infoUrl: {
            template: 'https://example.com/releases/{tag}',
            title: 'Release notes {version}'
          }
        }
      }, null, 2)
    );
    fs.writeFileSync(
      path.join(extensionDir, 'changelog.md'),
      '## 1.2.3\n### Fix\n- Corrected registration.\n'
    );

    let payload;
    const registrar = new UpdateReleaseRegistrar({
      UPDATES_SERVER_API_TOKEN: 'service-token',
      GITHUB_REPOSITORY: 'example-owner/example-repository',
      GITHUB_TOKEN: 'github-token',
      GITHUB_REF: 'refs/tags/v1.2.3',
      PROJECT_WORKSPACE: workspace
    }, async (url, options = {}) => {
      if (url.includes('api.github.com')) {
        return jsonResponse({
          assets: [{ id: 20, name: 'pkg_example-extension.v1.2.3.zip', size: 123 }]
        });
      }
      payload = JSON.parse(options.body);
      return jsonResponse({ extension: 'example-extension', version: '1.2.3' }, 201);
    });

    await registrar.registerRelease();
    assert.equal(registrar.serverUrl, 'https://updates.example.com');
    assert.equal(registrar.extensionSlug, 'example-extension');
    assert.deepEqual(payload.joomlaVersions, ['5', '6']);
    assert.equal(payload.phpMinimum, '8.2');
    assert.equal(payload.description, null);
    assert.equal(payload.infoUrl, 'https://example.com/releases/v1.2.3');
    assert.equal(payload.infoUrlTitle, 'Release notes 1.2.3');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('replaces placeholders in info URL title from env settings', async () => {
  let payload;
  const registrar = new UpdateReleaseRegistrar({
    UPDATES_SERVER_URL: 'https://updates.example.com',
    UPDATES_SERVER_API_TOKEN: 'service-token',
    UPDATES_EXTENSION_SLUG: 'example-extension',
    GITHUB_REPOSITORY: 'example-owner/example-repository',
    GITHUB_TOKEN: 'github-token',
    GITHUB_REF: 'refs/tags/v1.2.3-rc.1',
    UPDATE_INFO_URL: 'https://updates.example.com/releases/{version}',
    UPDATE_INFO_URL_TITLE: 'Notas {version} ({tag})'
  }, async (url, options = {}) => {
    if (url.includes('api.github.com')) {
      return jsonResponse({
        assets: [{
          id: 20,
          name: 'pkg_example-extension.v1.2.3-rc.1.zip',
          size: 123
        }]
      });
    }
    payload = JSON.parse(options.body);
    return jsonResponse({ extension: 'example-extension', version: '1.2.3-rc.1' }, 201);
  });

  await registrar.registerRelease();
  assert.equal(payload.infoUrl, 'https://updates.example.com/releases/1.2.3-rc.1');
  assert.equal(payload.infoUrlTitle, 'Notas 1.2.3-rc.1 (v1.2.3-rc.1)');
});

test('fails when multiple release configs exist and no selector is provided', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-config-ambiguous-'));
  try {
    const packageDir = path.join(workspace, 'packages', 'pkg-one');
    const componentDir = path.join(workspace, 'components', 'cmp-one');
    fs.mkdirSync(packageDir, { recursive: true });
    fs.mkdirSync(componentDir, { recursive: true });
    fs.writeFileSync(path.join(packageDir, 'release-config.json'), '{}');
    fs.writeFileSync(path.join(componentDir, 'release-config.json'), '{}');

    assert.throws(() => new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace
    }, async () => {}), /Multiple release-config/);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('rejects unsupported or malformed GitHub digests', () => {
  const registrar = new UpdateReleaseRegistrar({}, async () => {});

  assert.deepEqual(registrar.parseDigest(null), {});
  assert.deepEqual(
    registrar.parseDigest(`sha256:${'b'.repeat(64)}`),
    { sha256: 'b'.repeat(64) }
  );
  assert.throws(() => registrar.parseDigest('md5:invalid'), /Unsupported/);
  assert.throws(() => registrar.parseDigest('sha256:abcd'), /Invalid/);
});

test('resolves release config from UPDATE_VARIANT and registers matching slug', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-config-variant-'));
  try {
    const freeDir = path.join(workspace, 'packages', 'example-free');
    const proDir = path.join(workspace, 'packages', 'example-pro');
    fs.mkdirSync(freeDir, { recursive: true });
    fs.mkdirSync(proDir, { recursive: true });
    fs.writeFileSync(path.join(workspace, 'extensions-config.json'), JSON.stringify({
      variants: {
        free: { enabled: true, releaseConfigFile: 'packages/example-free/release-config.json' },
        pro: { enabled: true, releaseConfigFile: 'packages/example-pro/release-config.json' }
      }
    }, null, 2));
    fs.writeFileSync(path.join(freeDir, 'release-config.json'), JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example-free',
        extensionType: 'package'
      }
    }, null, 2));
    fs.writeFileSync(path.join(proDir, 'release-config.json'), JSON.stringify({
      updateServer: {
        url: 'https://updates.example.com',
        extensionSlug: 'example-pro',
        extensionType: 'package'
      }
    }, null, 2));

    const requests = [];
    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATE_VARIANT: 'free',
      UPDATES_SERVER_API_TOKEN: 'service-token',
      GITHUB_REPOSITORY: 'example-owner/example-repository',
      GITHUB_TOKEN: 'github-token',
      GITHUB_REF: 'refs/tags/v1.2.3'
    }, async (url, options = {}) => {
      requests.push({ url, options });
      if (url.includes('api.github.com')) {
        return jsonResponse({
          assets: [{ id: 20, name: 'pkg_example-free.v1.2.3.zip', size: 123 }]
        });
      }
      return jsonResponse({ extension: 'example-free', version: '1.2.3' }, 201);
    });

    await registrar.registerRelease();
    assert.match(registrar.releaseConfig.filePath, /packages\/example-free\/release-config\.json$/);
    assert.equal(requests[1].url, 'https://updates.example.com/api/v1/extensions/example-free/releases');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('fails when UPDATE_VARIANT is unknown', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'release-config-variant-unknown-'));
  try {
    fs.writeFileSync(path.join(workspace, 'extensions-config.json'), JSON.stringify({
      variants: {
        free: { enabled: true, releaseConfigFile: 'packages/example-free/release-config.json' }
      }
    }, null, 2));
    assert.throws(() => new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATE_VARIANT: 'pro'
    }, async () => {}), /Unknown UPDATE_VARIANT/);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('registers using published-artifacts.json without GitHub API calls', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'published-artifacts-workspace-'));
  try {
    const releasesDir = path.join(workspace, 'releases');
    fs.mkdirSync(releasesDir, { recursive: true });
    fs.writeFileSync(
      path.join(releasesDir, 'published-artifacts.json'),
      JSON.stringify({
        provider: 'custom-storage',
        tag: 'v1.2.3',
        artifacts: [
          {
            relativePath: 'packages/pkg_example-extension.v1.2.3.zip',
            fileName: 'pkg_example-extension.v1.2.3.zip',
            size: 321,
            id: 20,
            digest: `sha256:${'b'.repeat(64)}`,
            downloadUrl: 'https://downloads.example.com/v1.2.3/pkg_example-extension.v1.2.3.zip'
          }
        ]
      }, null, 2)
    );

    const requests = [];
    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATES_SERVER_URL: 'https://updates.example.com',
      UPDATES_SERVER_API_TOKEN: 'service-token',
      UPDATES_EXTENSION_SLUG: 'example-extension',
      GITHUB_REF: 'refs/tags/v1.2.3'
    }, async (url, options = {}) => {
      requests.push({ url, options });
      return jsonResponse({ extension: 'example-extension', version: '1.2.3' }, 201);
    });

    const result = await registrar.registerRelease();
    assert.equal(result.asset.name, 'pkg_example-extension.v1.2.3.zip');
    assert.equal(requests.length, 1);
    const payload = JSON.parse(requests[0].options.body);
    assert.equal(
      payload.assetDownloadUrl,
      'https://downloads.example.com/v1.2.3/pkg_example-extension.v1.2.3.zip'
    );
    assert.equal(payload.lengthBytes, 321);
    assert.equal(payload.assetId, 20);
    assert.equal(payload.sha256, 'b'.repeat(64));
    assert.match(
      requests[0].options.headers['Idempotency-Key'],
      /^example-extension-v1\.2\.3-\d+-payload-[a-f0-9]{12}$/
    );
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('selects a component from published-artifacts.json', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'published-component-artifacts-'));
  try {
    const releasesDir = path.join(workspace, 'releases');
    fs.mkdirSync(releasesDir, { recursive: true });
    fs.writeFileSync(
      path.join(releasesDir, 'published-artifacts.json'),
      JSON.stringify({
        artifacts: [{
          relativePath: 'components/com_abrcrm.v0.6.0-dev.01.zip',
          fileName: 'com_abrcrm.v0.6.0-dev.01.zip',
          downloadUrl: 'https://github.com/example/abrcrm/releases/download/v0.6.0-dev.01/com_abrcrm.v0.6.0-dev.01.zip'
        }]
      }, null, 2)
    );

    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      GITHUB_REF: 'refs/tags/v0.6.0-dev.01',
      UPDATES_EXTENSION_SLUG: 'abrcrm',
      UPDATES_EXTENSION_TYPE: 'component'
    }, async () => {});

    const artifact = registrar.getPublishedArtifact('0.6.0-dev.01');
    assert.equal(artifact.fileName, 'com_abrcrm.v0.6.0-dev.01.zip');
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('recovers digest from GitHub for an older published artifacts map', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'published-github-fallback-'));
  try {
    const releasesDir = path.join(workspace, 'releases');
    fs.mkdirSync(releasesDir, { recursive: true });
    fs.writeFileSync(
      path.join(releasesDir, 'published-artifacts.json'),
      JSON.stringify({
        provider: 'github',
        tag: 'v0.6.0-dev.01',
        artifacts: [{
          relativePath: 'components/com_abrcrm.v0.6.0-dev.01.zip',
          fileName: 'com_abrcrm.v0.6.0-dev.01.zip',
          downloadUrl: 'https://github.com/example/abrcrm/releases/download/v0.6.0-dev.01/com_abrcrm.v0.6.0-dev.01.zip'
        }]
      }, null, 2)
    );

    let payload;
    const registrar = new UpdateReleaseRegistrar({
      PROJECT_WORKSPACE: workspace,
      UPDATES_SERVER_URL: 'https://updates.example.com',
      UPDATES_SERVER_API_TOKEN: 'service-token',
      UPDATES_EXTENSION_SLUG: 'abrcrm',
      UPDATES_EXTENSION_TYPE: 'component',
      GITHUB_REPOSITORY: 'example/abrcrm',
      GITHUB_TOKEN: 'github-token',
      GITHUB_REF: 'refs/tags/v0.6.0-dev.01'
    }, async (url, options = {}) => {
      if (url.includes('api.github.com')) {
        return jsonResponse({
          body: 'Release notes',
          published_at: '2030-01-01T00:00:00Z',
          assets: [{
            id: 42,
            name: 'com_abrcrm.v0.6.0-dev.01.zip',
            size: 1234,
            digest: `sha256:${'c'.repeat(64)}`,
            url: 'https://api.github.com/repos/example/abrcrm/releases/assets/42'
          }]
        });
      }
      payload = JSON.parse(options.body);
      return jsonResponse({ extension: 'abrcrm', version: '0.6.0-dev.01' }, 201);
    });

    await registrar.registerRelease();
    assert.equal(payload.assetId, 42);
    assert.equal(payload.sha256, 'c'.repeat(64));
    assert.equal(
      payload.assetDownloadUrl,
      'https://api.github.com/repos/example/abrcrm/releases/assets/42'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
