const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  parseChangelogFile,
  resolveChangelogForVersion,
  resolveChangelogPath
} = require('../lib/update-server/changelog');

function withFixture(content, callback) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'changelog-'));
  try {
    const filePath = path.join(directory, 'changelog.md');
    fs.writeFileSync(filePath, content);
    return callback(filePath, directory);
  } finally {
    fs.rmSync(directory, { recursive: true });
  }
}

test('parses supported Joomla changelog categories and aliases', () => {
  withFixture(`# Changelog

## 1.7.0 - 2026-12-13

### Security
- Prevented unauthorized exports.
### Fixes
- Fixed duplicate sessions.
### Features
- Added attendance reports.
### Improvements
- Improved validation.
### Translations
- Updated Spanish.
### Remove
- Removed legacy import.
### Notes
- Requires PHP 8.1.
`, (filePath) => {
    const release = parseChangelogFile(filePath).get('1.7.0');
    assert.equal(release.date, '2026-12-13');
    assert.deepEqual(release.entries.security, ['Prevented unauthorized exports.']);
    assert.deepEqual(release.entries.fix, ['Fixed duplicate sessions.']);
    assert.deepEqual(release.entries.addition, ['Added attendance reports.']);
    assert.deepEqual(release.entries.change, ['Improved validation.']);
    assert.deepEqual(release.entries.language, ['Updated Spanish.']);
    assert.deepEqual(release.entries.remove, ['Removed legacy import.']);
    assert.deepEqual(release.entries.note, ['Requires PHP 8.1.']);
  });
});

test('resolves prereleases from a base version and prefers an exact version', () => {
  withFixture(`## 1.7.0
### Addition
- Base notes.

## 1.7.0-rc.2
### Fix
- RC-specific notes.
`, (filePath) => {
    assert.deepEqual(resolveChangelogForVersion(filePath, 'v1.7.0-rc.1').entries.addition, ['Base notes.']);
    const exact = resolveChangelogForVersion(filePath, '1.7.0-rc.2');
    assert.equal(exact.sourceVersion, '1.7.0-rc.2');
    assert.deepEqual(exact.entries.fix, ['RC-specific notes.']);
  });
});

test('rejects invalid, duplicate, ambiguous, and missing versions', () => {
  withFixture('## nope\n### Fix\n- Invalid.\n', (filePath) => {
    assert.throws(() => parseChangelogFile(filePath), /invalid changelog version/);
  });
  withFixture('## 1.0.0\n### Featurez\n- Invalid.\n', (filePath) => {
    assert.throws(() => parseChangelogFile(filePath), /unsupported changelog category/);
  });
  withFixture('## 1.0.0\n### Fix\n- One.\n## 1.0.0\n### Fix\n- Two.\n', (filePath) => {
    assert.throws(() => parseChangelogFile(filePath), /duplicate changelog version/);
  });
  withFixture('## 2.0.0\n### Fix\n- One.\n', (filePath) => {
    assert.throws(() => resolveChangelogForVersion(filePath, '1.0.0-rc.1'), /no changelog found/);
  });
});

test('resolves an extension-local package changelog and supports overrides', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-'));
  try {
    const packageDir = path.join(workspace, 'packages', 'ortentrenamientos');
    fs.mkdirSync(packageDir, { recursive: true });
    const filePath = path.join(packageDir, 'changelog.md');
    fs.writeFileSync(filePath, '## 1.0.0\n### Fix\n- Fixed.\n');

    assert.equal(resolveChangelogPath({
      workspace,
      extensionSlug: 'ortentrenamientos',
      extensionType: 'package'
    }), filePath);
    assert.equal(resolveChangelogPath({
      workspace,
      override: filePath
    }), filePath);
    assert.throws(() => resolveChangelogPath({
      workspace,
      override: 'missing.md'
    }), /does not exist/);

    const componentDir = path.join(workspace, 'components', 'ortentrenamientos');
    fs.mkdirSync(componentDir, { recursive: true });
    fs.writeFileSync(path.join(componentDir, 'changelog.md'), '## 1.0.0\n### Fix\n- Fixed.\n');
    assert.throws(() => resolveChangelogPath({
      workspace,
      extensionSlug: 'ortentrenamientos',
      extensionType: 'extension'
    }), /Multiple changelog files/);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});

test('resolves a changelog from the configured extensionsRoot', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-root-'));
  try {
    const packageDir = path.join(
      workspace,
      'joomla_extensions',
      'packages',
      'ortentrenamientos'
    );
    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(
      path.join(workspace, 'extensions-config.json'),
      JSON.stringify({
        extensionsRoot: 'joomla_extensions',
        paths: {
          packagesDir: 'packages'
        },
        enabled: {
          packages: ['ortentrenamientos']
        }
      }, null, 2)
    );
    const filePath = path.join(packageDir, 'changelog.md');
    fs.writeFileSync(filePath, '## 1.6.9\n### Fix\n- Fixed workflow.\n');

    assert.equal(resolveChangelogPath({
      workspace,
      extensionSlug: 'ortentrenamientos',
      extensionType: 'package'
    }), filePath);
  } finally {
    fs.rmSync(workspace, { recursive: true });
  }
});
