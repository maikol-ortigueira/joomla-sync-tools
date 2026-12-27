const fs = require('fs');
const path = require('path');
const { getReleaseConfigSearchRoots } = require('../extensions-config');

const SECRET_KEY_PATTERN = /(token|secret|password|api[_-]?key|private[_-]?key|authorization)/i;
const EXTENSION_TYPES = new Set([
  'component', 'module', 'plugin', 'package', 'library', 'template', 'file', 'language'
]);

function loadReleaseConfig({
  workspace,
  override,
  extensionSlug,
  extensionType = 'package'
} = {}) {
  const filePath = resolveReleaseConfigPath({
    workspace,
    override,
    extensionSlug,
    extensionType
  });
  if (!filePath) {
    return null;
  }
  const parsed = readJson(filePath);
  return {
    filePath,
    config: validateReleaseConfig(parsed, filePath)
  };
}

function resolveReleaseConfigPath({
  workspace,
  override,
  extensionSlug,
  extensionType = 'package'
} = {}) {
  if (override) {
    const filePath = path.isAbsolute(override)
      ? override
      : path.resolve(workspace || process.cwd(), override);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Release config file does not exist: ${filePath}`);
    }
    return filePath;
  }
  if (!workspace) {
    return null;
  }

  const candidates = extensionSlug
    ? candidatePaths(workspace, extensionSlug, extensionType)
      .filter((filePath) => fs.existsSync(filePath))
    : [];
  if (candidates.length > 1) {
    throw new Error(`Multiple release-config.json files found: ${candidates.join(', ')}`);
  }
  if (candidates.length === 1) {
    return candidates[0];
  }

  const searchRoots = getReleaseConfigSearchRoots(workspace)
    .filter((rootPath) => fs.existsSync(rootPath));
  const discovered = searchRoots
    .flatMap((rootPath) => discoverReleaseConfigFiles(rootPath))
    .filter((filePath, index, all) => all.indexOf(filePath) === index);
  if (discovered.length === 0) {
    return null;
  }
  if (discovered.length > 1) {
    throw new Error(
      `Multiple release-config.json files found. Set UPDATES_CONFIG_FILE explicitly: ${discovered.join(', ')}`
    );
  }
  return discovered[0];
}

function discoverReleaseConfigFiles(workspace) {
  const files = [];
  walk(workspace, (filePath, dirent) => {
    if (dirent.name === 'release-config.json') {
      files.push(filePath);
    }
  });
  return files;
}

function walk(directory, callback) {
  const skipDirectories = new Set(['.git', 'node_modules', 'releases', '.sync-backups']);
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (skipDirectories.has(entry.name)) {
        continue;
      }
      walk(path.join(directory, entry.name), callback);
      continue;
    }
    callback(path.join(directory, entry.name), entry);
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`${filePath}: invalid JSON (${error.message})`);
    }
    throw error;
  }
}

function validateReleaseConfig(input, filePath) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error(`${filePath}: release config must be a JSON object`);
  }

  assertNoSensitiveKeys(input, filePath);

  assertAllowedKeys(
    input,
    new Set(['$schema', 'updateServer', 'release']),
    filePath,
    'root'
  );

  const updateServer = input.updateServer || {};
  const release = input.release || {};

  assertObject(updateServer, filePath, 'updateServer');
  assertObject(release, filePath, 'release');
  assertAllowedKeys(
    updateServer,
    new Set(['url', 'extensionSlug', 'extensionElement', 'extensionType']),
    filePath,
    'updateServer'
  );
  assertAllowedKeys(
    release,
    new Set(['version', 'joomlaVersions', 'phpMinimum', 'infoUrl', 'includeDescription']),
    filePath,
    'release'
  );

  const infoUrl = release.infoUrl || {};
  assertObject(infoUrl, filePath, 'release.infoUrl');
  assertAllowedKeys(
    infoUrl,
    new Set(['template', 'title']),
    filePath,
    'release.infoUrl'
  );

  const config = {
    updateServer: {
      url: optionalUrl(updateServer.url, filePath, 'updateServer.url'),
      extensionSlug: optionalSlug(updateServer.extensionSlug, filePath, 'updateServer.extensionSlug'),
      extensionElement: optionalElement(updateServer.extensionElement, filePath, 'updateServer.extensionElement'),
      extensionType: optionalExtensionType(updateServer.extensionType, filePath, 'updateServer.extensionType')
    },
    release: {
      version: optionalReleaseVersion(release.version, filePath, 'release.version'),
      joomlaVersions: optionalJoomlaVersions(release.joomlaVersions, filePath, 'release.joomlaVersions'),
      phpMinimum: optionalPhpMinimum(release.phpMinimum, filePath, 'release.phpMinimum'),
      includeDescription: optionalBoolean(release.includeDescription, filePath, 'release.includeDescription'),
      infoUrlTemplate: optionalUrlTemplate(infoUrl.template, filePath, 'release.infoUrl.template'),
      infoUrlTitle: optionalString(infoUrl.title, filePath, 'release.infoUrl.title')
    }
  };

  return config;
}

function candidatePaths(workspace, slug, extensionType) {
  const names = new Set([slug, slug.replace(/^pkg_/, '')]);
  const rootsByType = {
    package: ['packages'],
    component: ['components'],
    module: ['modules/site', 'modules/admin'],
    plugin: ['plugins'],
    template: ['templates/site', 'templates/admin'],
    library: ['libraries'],
    file: ['files'],
    language: ['language']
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
              candidates.push(path.join(pluginsRoot, group.name, name, 'release-config.json'));
            }
          }
        }
      }
    } else {
      for (const name of names) {
        candidates.push(path.join(workspace, root, name, 'release-config.json'));
      }
    }
  }
  return [...new Set(candidates)];
}

function assertNoSensitiveKeys(value, filePath, scope = 'root') {
  if (!value || typeof value !== 'object') {
    return;
  }
  for (const [key, nestedValue] of Object.entries(value)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      throw new Error(`${filePath}: sensitive key "${scope}.${key}" is not allowed in release-config.json`);
    }
    if (nestedValue && typeof nestedValue === 'object' && !Array.isArray(nestedValue)) {
      assertNoSensitiveKeys(nestedValue, filePath, `${scope}.${key}`);
    }
  }
}

function assertObject(value, filePath, fieldName) {
  if (value === undefined || value === null) {
    return;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${filePath}: ${fieldName} must be an object`);
  }
}

function assertAllowedKeys(value, allowed, filePath, fieldName) {
  for (const key of Object.keys(value || {})) {
    if (!allowed.has(key)) {
      throw new Error(`${filePath}: unsupported key "${fieldName}.${key}"`);
    }
  }
}

function optionalString(value, filePath, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`${filePath}: ${fieldName} must be a string`);
  }
  return value;
}

function optionalUrl(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  try {
    const parsed = new URL(stringValue);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error('Unsupported protocol');
    }
    return parsed.toString().replace(/\/$/, '');
  } catch {
    throw new Error(`${filePath}: ${fieldName} must be a valid HTTP(S) URL`);
  }
}

function optionalSlug(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  if (!/^[a-z0-9][a-z0-9_.-]*$/.test(stringValue)) {
    throw new Error(`${filePath}: ${fieldName} has an invalid slug`);
  }
  return stringValue;
}

function optionalElement(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  if (!/^[a-z0-9][a-z0-9_.-]*$/.test(stringValue)) {
    throw new Error(`${filePath}: ${fieldName} has an invalid element`);
  }
  return stringValue;
}

function optionalUrlTemplate(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  const candidate = stringValue
    .replaceAll('{tag}', 'v1.0.0')
    .replaceAll('{version}', '1.0.0');
  optionalUrl(candidate, filePath, fieldName);
  return stringValue;
}

function optionalExtensionType(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  if (!EXTENSION_TYPES.has(stringValue)) {
    throw new Error(`${filePath}: ${fieldName} has an invalid extension type`);
  }
  return stringValue;
}

function optionalReleaseVersion(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  const normalized = stringValue.startsWith('v') ? stringValue.slice(1) : stringValue;
  if (!/^\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/.test(normalized)) {
    throw new Error(`${filePath}: ${fieldName} must be a valid release version`);
  }
  return normalized;
}

function optionalJoomlaVersions(value, filePath, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${filePath}: ${fieldName} must be a non-empty array`);
  }
  const normalized = value.map((version) => String(version).trim()).filter(Boolean);
  if (normalized.length !== value.length
      || normalized.some((version) => !/^(?:3|4|5|6)(?:\.\d+)?$/.test(version))) {
    throw new Error(`${filePath}: ${fieldName} contains unsupported Joomla versions`);
  }
  return normalized;
}

function optionalPhpMinimum(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  if (!/^\d+(?:\.\d+){0,2}$/.test(stringValue)) {
    throw new Error(`${filePath}: ${fieldName} has an invalid version format`);
  }
  return stringValue;
}

function optionalBoolean(value, filePath, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${filePath}: ${fieldName} must be a boolean`);
  }
  return value;
}

module.exports = {
  loadReleaseConfig,
  resolveReleaseConfigPath,
  validateReleaseConfig
};
