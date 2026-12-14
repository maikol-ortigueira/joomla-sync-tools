const fs = require('fs');
const path = require('path');
const { getReleaseConfigSearchRoots } = require('../extensions-config');

const CATEGORIES = ['security', 'fix', 'language', 'addition', 'change', 'remove', 'note'];
const ALIASES = {
  fixes: 'fix',
  fixed: 'fix',
  bugfixes: 'fix',
  'security fixes': 'security',
  added: 'addition',
  features: 'addition',
  changed: 'change',
  improvements: 'change',
  removed: 'remove',
  deprecated: 'remove',
  translations: 'language',
  i18n: 'language',
  notes: 'note'
};
const VERSION_PATTERN = /^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/;

function parseChangelogFile(filePath) {
  const markdown = fs.readFileSync(filePath, 'utf8');
  const releases = new Map();
  let current = null;
  let category = null;

  markdown.split(/\r?\n/).forEach((line, index) => {
    const lineNumber = index + 1;
    const versionMatch = /^##\s+v?(\S+?)(?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/.exec(line);
    if (versionMatch) {
      const version = versionMatch[1];
      if (!VERSION_PATTERN.test(version)) {
        throw new Error(`${filePath}:${lineNumber}: invalid changelog version "${version}"`);
      }
      if (releases.has(version)) {
        throw new Error(`${filePath}:${lineNumber}: duplicate changelog version "${version}"`);
      }
      current = createRelease(version, versionMatch[2] || null);
      releases.set(version, current);
      category = null;
      return;
    }

    const categoryMatch = /^###\s+(.+?)\s*$/.exec(line);
    if (categoryMatch) {
      if (!current) {
        throw new Error(`${filePath}:${lineNumber}: category found before a version`);
      }
      const requested = categoryMatch[1].toLowerCase();
      category = ALIASES[requested] || requested;
      if (!CATEGORIES.includes(category)) {
        throw new Error(`${filePath}:${lineNumber}: unsupported changelog category "${categoryMatch[1]}"`);
      }
      return;
    }

    const itemMatch = /^\s*[-*]\s+(.+?)\s*$/.exec(line);
    if (itemMatch) {
      if (!current || !category) {
        throw new Error(`${filePath}:${lineNumber}: changelog item found outside a version category`);
      }
      current.entries[category].push(itemMatch[1]);
      return;
    }

    if (/^\s{2,}\S/.test(line) && current && category && lastItem(current.entries[category])) {
      current.entries[category][current.entries[category].length - 1] += ` ${line.trim()}`;
    }
  });

  for (const [version, release] of releases) {
    if (!Object.values(release.entries).some((items) => items.length)) {
      throw new Error(`${filePath}: version "${version}" has no changelog items`);
    }
  }

  if (!releases.size) {
    throw new Error(`${filePath}: no changelog versions found`);
  }
  return releases;
}

function resolveChangelogForVersion(filePath, releaseVersion) {
  const releases = parseChangelogFile(filePath);
  const exactVersion = String(releaseVersion).replace(/^v/, '');
  const baseVersion = exactVersion.split(/[+-]/, 1)[0];
  const sourceVersion = releases.has(exactVersion) ? exactVersion : baseVersion;
  const release = releases.get(sourceVersion);
  if (!release) {
    throw new Error(
      `${filePath}: no changelog found for version "${exactVersion}" or base version "${baseVersion}"`
    );
  }
  return {
    sourceVersion,
    releaseVersion: exactVersion,
    entries: release.entries
  };
}

function resolveChangelogPath({
  workspace,
  override,
  extensionSlug,
  extensionType = 'package'
}) {
  if (override) {
    const filePath = path.isAbsolute(override)
      ? override
      : path.resolve(workspace || process.cwd(), override);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Changelog file does not exist: ${filePath}`);
    }
    return filePath;
  }
  if (!workspace) {
    return null;
  }

  const candidates = candidatePaths(workspace, extensionSlug, extensionType)
    .filter((filePath) => fs.existsSync(filePath));
  if (candidates.length > 1) {
    throw new Error(`Multiple changelog files found for extension "${extensionSlug}": ${candidates.join(', ')}`);
  }
  return candidates[0] || null;
}

function candidatePaths(workspace, slug, extensionType) {
  const names = new Set([slug, slug.replace(/^pkg_/, '')]);
  const configuredRoots = getReleaseConfigSearchRoots(workspace);
  const configuredCandidates = configuredRoots.map((rootPath) => (
    path.join(rootPath, 'changelog.md')
  ));
  const rootsByType = {
    package: ['packages'],
    component: ['components'],
    module: ['modules/site', 'modules/admin'],
    plugin: ['plugins'],
    template: ['templates/site', 'templates/admin'],
    library: ['libraries'],
    file: ['files']
  };
  const roots = rootsByType[extensionType] || Object.values(rootsByType).flat();
  const candidates = [];
  for (const root of roots) {
    if (root === 'plugins') {
      const pluginsRoot = path.join(workspace, root);
      if (fs.existsSync(pluginsRoot)) {
        for (const group of fs.readdirSync(pluginsRoot, { withFileTypes: true })) {
          if (group.isDirectory()) {
            for (const name of names) {
              candidates.push(path.join(pluginsRoot, group.name, name, 'changelog.md'));
            }
          }
        }
      }
    } else {
      for (const name of names) {
        candidates.push(path.join(workspace, root, name, 'changelog.md'));
      }
    }
  }
  return [...new Set([...configuredCandidates, ...candidates])];
}

function createRelease(version, date) {
  return {
    version,
    date,
    entries: Object.fromEntries(CATEGORIES.map((category) => [category, []]))
  };
}

function lastItem(items) {
  return items[items.length - 1];
}

module.exports = {
  CATEGORIES,
  parseChangelogFile,
  resolveChangelogForVersion,
  resolveChangelogPath
};
