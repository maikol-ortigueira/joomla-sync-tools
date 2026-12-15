const fs = require('fs');
const path = require('path');
const { isExtensionSelected } = require('./extensions-config');

function collectExtensionDirs(projectConfig) {
  const dirs = [];

  if (projectConfig.components.enabled
    && projectConfig.components.srcDir
    && fs.existsSync(projectConfig.components.srcDir)
    && isExtensionSelected(projectConfig.components.selection, path.basename(projectConfig.components.srcDir))) {
    dirs.push(projectConfig.components.srcDir);
  }

  collectContextDirs(
    dirs,
    projectConfig.modules.site.enabled,
    projectConfig.modules.site.srcDir,
    projectConfig.modules.site.selection
  );
  collectContextDirs(
    dirs,
    projectConfig.modules.admin.enabled,
    projectConfig.modules.admin.srcDir,
    projectConfig.modules.admin.selection
  );
  collectPluginDirs(dirs, projectConfig.plugins.enabled, projectConfig.plugins.srcDir, projectConfig.plugins.selection);
  collectContextDirs(
    dirs,
    projectConfig.templates.site.enabled,
    projectConfig.templates.site.srcDir,
    projectConfig.templates.site.selection
  );
  collectContextDirs(
    dirs,
    projectConfig.templates.admin.enabled,
    projectConfig.templates.admin.srcDir,
    projectConfig.templates.admin.selection
  );
  collectContextDirs(
    dirs,
    projectConfig.libraries.enabled,
    projectConfig.libraries.srcDir,
    projectConfig.libraries.selection
  );

  return dirs;
}

function collectPackageDirs(projectConfig) {
  const dirs = [];
  collectContextDirs(
    dirs,
    projectConfig.packages.enabled,
    projectConfig.packages.srcDir,
    projectConfig.packages.selection
  );
  return dirs;
}

function collectContextDirs(result, enabled, srcDir, selection) {
  if (!enabled || !srcDir || !fs.existsSync(srcDir)) {
    return;
  }

  for (const entry of fs.readdirSync(srcDir)) {
    const subPath = path.join(srcDir, entry);
    if (!fs.statSync(subPath).isDirectory()) {
      continue;
    }
    if (!isExtensionSelected(selection, entry)) {
      continue;
    }
    result.push(subPath);
  }
}

function collectPluginDirs(result, enabled, srcDir, selection) {
  if (!enabled || !srcDir || !fs.existsSync(srcDir)) {
    return;
  }

  for (const group of fs.readdirSync(srcDir)) {
    const groupPath = path.join(srcDir, group);
    if (!fs.statSync(groupPath).isDirectory()) {
      continue;
    }

    for (const plugin of fs.readdirSync(groupPath)) {
      const pluginPath = path.join(groupPath, plugin);
      if (!fs.statSync(pluginPath).isDirectory()) {
        continue;
      }
      if (!isExtensionSelected(selection, plugin, group)) {
        continue;
      }
      result.push(pluginPath);
    }
  }
}

module.exports = {
  collectExtensionDirs,
  collectPackageDirs
};
