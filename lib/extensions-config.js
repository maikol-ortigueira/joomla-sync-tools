const fs = require('fs');
const path = require('path');

const EXTENSION_TYPES = [
  'components',
  'modulesSite',
  'modulesAdmin',
  'plugins',
  'templatesSite',
  'templatesAdmin',
  'libraries',
  'packages',
  'media'
];

function resolveExtensionsConfigPath(projectPath, override) {
  const root = projectPath || process.cwd();
  const target = override || 'extensions-config.json';
  return path.isAbsolute(target) ? target : path.join(root, target);
}

function loadExtensionsConfig(projectPath, options = {}) {
  const filePath = resolveExtensionsConfigPath(projectPath, options.override);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const parsed = readJson(filePath);
  return {
    filePath,
    config: validateExtensionsConfig(parsed, filePath)
  };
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

function validateExtensionsConfig(input, filePath) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error(`${filePath}: extensions config must be a JSON object`);
  }

  assertAllowedKeys(
    input,
    new Set(['$schema', 'projectName', 'version', 'extensionsRoot', 'paths', 'enabled', 'sync', 'packaging', 'ignorePatterns', 'variants']),
    filePath,
    'root'
  );

  const paths = input.paths || {};
  const enabled = input.enabled || {};
  const sync = input.sync || {};
  const packaging = input.packaging || {};

  assertObject(paths, filePath, 'paths');
  assertObject(enabled, filePath, 'enabled');
  assertObject(sync, filePath, 'sync');
  assertObject(packaging, filePath, 'packaging');

  assertAllowedKeys(
    paths,
    new Set([
      'componentsDir',
      'modulesSiteDir',
      'modulesAdminDir',
      'pluginsDir',
      'templatesSiteDir',
      'templatesAdminDir',
      'librariesDir',
      'packagesDir',
      'mediaDir'
    ]),
    filePath,
    'paths'
  );
  assertAllowedKeys(
    enabled,
    new Set([
      'components',
      'modules',
      'modulesSite',
      'modulesAdmin',
      'plugins',
      'templates',
      'templatesSite',
      'templatesAdmin',
      'libraries',
      'packages',
      'media'
    ]),
    filePath,
    'enabled'
  );
  assertAllowedKeys(sync, new Set(['autoSync', 'createBackups', 'backupDir']), filePath, 'sync');
  assertAllowedKeys(packaging, new Set(['outputDir', 'useVersion']), filePath, 'packaging');

  const normalized = {
    schema: optionalString(input.$schema, filePath, '$schema'),
    projectName: optionalString(input.projectName, filePath, 'projectName'),
    version: optionalString(input.version, filePath, 'version'),
    extensionsRoot: optionalRelativePath(input.extensionsRoot, filePath, 'extensionsRoot') || '.',
    paths: {
      componentsDir: optionalRelativePath(paths.componentsDir, filePath, 'paths.componentsDir'),
      modulesSiteDir: optionalRelativePath(paths.modulesSiteDir, filePath, 'paths.modulesSiteDir'),
      modulesAdminDir: optionalRelativePath(paths.modulesAdminDir, filePath, 'paths.modulesAdminDir'),
      pluginsDir: optionalRelativePath(paths.pluginsDir, filePath, 'paths.pluginsDir'),
      templatesSiteDir: optionalRelativePath(paths.templatesSiteDir, filePath, 'paths.templatesSiteDir'),
      templatesAdminDir: optionalRelativePath(paths.templatesAdminDir, filePath, 'paths.templatesAdminDir'),
      librariesDir: optionalRelativePath(paths.librariesDir, filePath, 'paths.librariesDir'),
      packagesDir: optionalRelativePath(paths.packagesDir, filePath, 'paths.packagesDir'),
      mediaDir: optionalRelativePath(paths.mediaDir, filePath, 'paths.mediaDir')
    },
    enabled: {
      components: normalizeSelection(enabled.components, filePath, 'enabled.components'),
      modules: normalizeContexts(
        enabled.modules,
        enabled.modulesSite,
        enabled.modulesAdmin,
        filePath,
        'enabled.modules'
      ),
      plugins: normalizePluginGroups(enabled.plugins, filePath, 'enabled.plugins'),
      templates: normalizeContexts(
        enabled.templates,
        enabled.templatesSite,
        enabled.templatesAdmin,
        filePath,
        'enabled.templates'
      ),
      libraries: normalizeSelection(enabled.libraries, filePath, 'enabled.libraries'),
      packages: normalizeSelection(enabled.packages, filePath, 'enabled.packages'),
      media: normalizeSelection(enabled.media, filePath, 'enabled.media')
    },
    ignorePatterns: normalizeIgnorePatterns(input.ignorePatterns, filePath),
    sync: {
      autoSync: optionalBoolean(sync.autoSync, filePath, 'sync.autoSync'),
      createBackups: optionalBoolean(sync.createBackups, filePath, 'sync.createBackups'),
      backupDir: optionalRelativePath(sync.backupDir, filePath, 'sync.backupDir')
    },
    packaging: {
      outputDir: optionalPath(packaging.outputDir, filePath, 'packaging.outputDir'),
      useVersion: optionalBoolean(packaging.useVersion, filePath, 'packaging.useVersion')
    },
    variants: normalizeVariants(input.variants, filePath)
  };

  return applyDefaults(normalized);
}

function applyDefaults(config) {
  return {
    projectName: config.projectName || 'unknown',
    version: config.version || null,
    extensionsRoot: config.extensionsRoot || '.',
    paths: {
      componentsDir: config.paths.componentsDir || null,
      modulesSiteDir: config.paths.modulesSiteDir || 'modules/site',
      modulesAdminDir: config.paths.modulesAdminDir || 'modules/admin',
      pluginsDir: config.paths.pluginsDir || 'plugins',
      templatesSiteDir: config.paths.templatesSiteDir || 'templates/site',
      templatesAdminDir: config.paths.templatesAdminDir || 'templates/admin',
      librariesDir: config.paths.librariesDir || 'libraries',
      packagesDir: config.paths.packagesDir || 'packages',
      mediaDir: config.paths.mediaDir || 'media'
    },
    enabled: {
      components: defaultSelection(config.enabled.components, true),
      modules: {
        site: defaultSelection(config.enabled.modules.site, false),
        admin: defaultSelection(config.enabled.modules.admin, false)
      },
      plugins: config.enabled.plugins === null ? {} : config.enabled.plugins,
      templates: {
        site: defaultSelection(config.enabled.templates.site, false),
        admin: defaultSelection(config.enabled.templates.admin, false)
      },
      libraries: defaultSelection(config.enabled.libraries, false),
      packages: defaultSelection(config.enabled.packages, false),
      media: defaultSelection(config.enabled.media, false)
    },
    ignorePatterns: config.ignorePatterns.length
      ? config.ignorePatterns
      : ['node_modules', 'dist', 'build', '.git', '.env*', '*.log', '*.bak', 'package-lock.json'],
    sync: {
      autoSync: config.sync.autoSync !== false,
      createBackups: config.sync.createBackups === true,
      backupDir: config.sync.backupDir || '.sync-backups'
    },
    packaging: {
      outputDir: config.packaging.outputDir || 'releases',
      useVersion: config.packaging.useVersion !== false
    },
    variants: config.variants || {}
  };
}

function getReleaseConfigSearchRoots(workspace) {
  const loaded = loadExtensionsConfig(workspace);
  if (!loaded) {
    return [workspace];
  }
  const { config } = loaded;
  const base = path.join(workspace, config.extensionsRoot || '.');
  const roots = new Set();
  const selections = {
    components: config.enabled.components,
    modulesSite: config.enabled.modules.site,
    modulesAdmin: config.enabled.modules.admin,
    plugins: config.enabled.plugins,
    templatesSite: config.enabled.templates.site,
    templatesAdmin: config.enabled.templates.admin,
    libraries: config.enabled.libraries,
    packages: config.enabled.packages,
    media: config.enabled.media
  };
  for (const key of EXTENSION_TYPES) {
    if (!isSelectionEnabled(selections[key])) {
      continue;
    }
    const dir = resolveTypeDir(base, config.paths, key);
    if (!dir) {
      continue;
    }
    const selection = selections[key];
    if (selection === true) {
      roots.add(dir);
      continue;
    }
    if (key === 'plugins') {
      for (const [group, names] of Object.entries(selection)) {
        for (const selectedName of names) {
          roots.add(path.join(dir, group, selectedName));
        }
      }
      continue;
    }
    for (const selectedName of selection) {
      if (key === 'components' && path.basename(dir) === selectedName) {
        roots.add(dir);
        continue;
      }
      roots.add(path.join(dir, selectedName));
    }
  }
  return roots.size ? [...roots] : [base];
}

function resolveTypeDir(base, paths, key) {
  const map = {
    components: paths.componentsDir,
    modulesSite: paths.modulesSiteDir,
    modulesAdmin: paths.modulesAdminDir,
    plugins: paths.pluginsDir,
    templatesSite: paths.templatesSiteDir,
    templatesAdmin: paths.templatesAdminDir,
    libraries: paths.librariesDir,
    packages: paths.packagesDir,
    media: paths.mediaDir
  };
  const value = map[key];
  if (!value) {
    return null;
  }
  return path.join(base, value);
}

function assertAllowedKeys(value, allowed, filePath, fieldName) {
  for (const key of Object.keys(value || {})) {
    if (!allowed.has(key)) {
      throw new Error(`${filePath}: unsupported key "${fieldName}.${key}"`);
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

function optionalString(value, filePath, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`${filePath}: ${fieldName} must be a string`);
  }
  return value.trim();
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

function normalizeSelection(value, filePath, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (!Array.isArray(value)) {
    throw new Error(`${filePath}: ${fieldName} must be a boolean or array of names`);
  }
  const normalized = value.map((entry) => optionalString(entry, filePath, `${fieldName}[]`));
  if (normalized.some((entry) => !entry)) {
    throw new Error(`${filePath}: ${fieldName} cannot contain empty names`);
  }
  if (new Set(normalized).size !== normalized.length) {
    throw new Error(`${filePath}: ${fieldName} cannot contain duplicate names`);
  }
  return normalized;
}

function normalizeContexts(value, legacySite, legacyAdmin, filePath, fieldName) {
  if (value === undefined || value === null) {
    return {
      site: normalizeSelection(legacySite, filePath, `${fieldName}.site`),
      admin: normalizeSelection(legacyAdmin, filePath, `${fieldName}.admin`)
    };
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${filePath}: ${fieldName} must be an object with site/admin selections`);
  }
  assertAllowedKeys(value, new Set(['site', 'admin']), filePath, fieldName);
  return {
    site: normalizeSelection(value.site, filePath, `${fieldName}.site`),
    admin: normalizeSelection(value.admin, filePath, `${fieldName}.admin`)
  };
}

function normalizePluginGroups(value, filePath, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    const grouped = {};
    for (const entry of value) {
      const normalized = optionalString(entry, filePath, `${fieldName}[]`);
      const separatorIndex = normalized ? normalized.indexOf(':') : -1;
      if (separatorIndex <= 0 || separatorIndex === normalized.length - 1) {
        throw new Error(`${filePath}: ${fieldName} legacy names must use group:name format`);
      }
      const group = normalized.slice(0, separatorIndex);
      grouped[group] ||= [];
      grouped[group].push(normalized.slice(separatorIndex + 1));
    }
    value = grouped;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${filePath}: ${fieldName} must be an object keyed by plugin group`);
  }
  return Object.fromEntries(Object.entries(value).map(([group, names]) => {
    if (!/^[a-z0-9_.-]+$/.test(group)) {
      throw new Error(`${filePath}: ${fieldName}.${group} has an invalid plugin group`);
    }
    return [group, normalizeSelection(names, filePath, `${fieldName}.${group}`)];
  }));
}

function defaultSelection(value, fallback) {
  return value === null || value === undefined ? fallback : value;
}

function isSelectionEnabled(selection) {
  return selection === true
    || (Array.isArray(selection) && selection.length > 0)
    || (selection && typeof selection === 'object'
      && Object.values(selection).some((names) => isSelectionEnabled(names)));
}

function isExtensionSelected(selection, name, group = null) {
  if (selection === true) {
    return true;
  }
  if (selection && !Array.isArray(selection) && typeof selection === 'object') {
    if (!group) {
      return Object.values(selection).some((names) => isExtensionSelected(names, name));
    }
    return isExtensionSelected(selection[group], name);
  }
  if (!Array.isArray(selection) || selection.length === 0) {
    return false;
  }
  return selection.includes(name);
}

function optionalPath(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  return stringValue;
}

function optionalRelativePath(value, filePath, fieldName) {
  const stringValue = optionalString(value, filePath, fieldName);
  if (!stringValue) {
    return null;
  }
  if (path.isAbsolute(stringValue)) {
    throw new Error(`${filePath}: ${fieldName} must be a relative path`);
  }
  return stringValue.replace(/\\/g, '/');
}

function normalizeIgnorePatterns(value, filePath, fieldName = 'ignorePatterns') {
  if (value === undefined || value === null || value === '') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.map((entry) => optionalString(entry, filePath, `${fieldName}[]`)).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  throw new Error(`${filePath}: ${fieldName} must be an array or comma-separated string`);
}

function normalizeVariants(value, filePath) {
  if (value === undefined || value === null) {
    return {};
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${filePath}: variants must be an object`);
  }

  const entries = Object.entries(value).map(([name, variant]) => {
    if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(name)) {
      throw new Error(`${filePath}: variants.${name} has an invalid variant name`);
    }
    if (typeof variant !== 'object' || !variant || Array.isArray(variant)) {
      throw new Error(`${filePath}: variants.${name} must be an object`);
    }

    assertAllowedKeys(
      variant,
      new Set(['enabled', 'layers', 'excludePatterns', 'releaseConfigFile']),
      filePath,
      `variants.${name}`
    );

    const layers = normalizeVariantLayers(variant.layers, filePath, name);
    return [name, {
      enabled: optionalBoolean(variant.enabled, filePath, `variants.${name}.enabled`) !== false,
      layers,
      excludePatterns: normalizeIgnorePatterns(variant.excludePatterns, filePath, `variants.${name}.excludePatterns`),
      releaseConfigFile: optionalRelativePath(
        variant.releaseConfigFile,
        filePath,
        `variants.${name}.releaseConfigFile`
      )
    }];
  });

  return Object.fromEntries(entries);
}

function normalizeVariantLayers(value, filePath, variantName) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error(`${filePath}: variants.${variantName}.layers must be an array`);
  }
  return value.map((layer, index) => {
    if (typeof layer !== 'object' || !layer || Array.isArray(layer)) {
      throw new Error(`${filePath}: variants.${variantName}.layers[${index}] must be an object`);
    }
    assertAllowedKeys(
      layer,
      new Set(['from', 'to']),
      filePath,
      `variants.${variantName}.layers[${index}]`
    );

    const from = optionalRelativePath(layer.from, filePath, `variants.${variantName}.layers[${index}].from`);
    if (!from) {
      throw new Error(`${filePath}: variants.${variantName}.layers[${index}].from is required`);
    }
    return {
      from,
      to: optionalRelativePath(layer.to, filePath, `variants.${variantName}.layers[${index}].to`) || '.'
    };
  });
}

module.exports = {
  loadExtensionsConfig,
  resolveExtensionsConfigPath,
  validateExtensionsConfig,
  getReleaseConfigSearchRoots,
  isSelectionEnabled,
  isExtensionSelected
};
