const fs = require('fs');
const path = require('path');
require('dotenv').config();

class ConfigLoader {
  constructor(systemEnvPath) {
    this.systemEnvPath = systemEnvPath;
    this.systemConfig = this.loadSystemConfig();
    this.projectConfig = this.loadProjectConfig();
  }

  get projectPath() {
    return this.systemConfig.projectPath;
  }

  loadSystemConfig() {
    const projectPath = process.env.PROJECT_PATH;
    
    if (!projectPath) {
      throw new Error('PROJECT_PATH no está configurado en .env del sistema');
    }

    if (!fs.existsSync(projectPath)) {
      throw new Error(`Ruta del proyecto no existe: ${projectPath}`);
    }

    return {
      projectPath: path.resolve(projectPath),
      syncMode: process.env.SYNC_MODE || 'watch-sync',
      debug: process.env.DEBUG === 'true',
      logLevel: process.env.LOG_LEVEL || 'info',
      writeStabilityThreshold: parseInt(process.env.WRITE_STABILITY_THRESHOLD) || 300
    };
  }

  loadProjectConfig() {
    const projectEnvPath = path.join(this.systemConfig.projectPath, '.env');

    if (!fs.existsSync(projectEnvPath)) {
      throw new Error(`No existe .env en el proyecto: ${projectEnvPath}`);
    }

    const envContent = fs.readFileSync(projectEnvPath, 'utf8');
    const config = {};

    envContent.split('\n').forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;

      const [key, ...valueParts] = trimmed.split('=');
      config[key.trim()] = valueParts.join('=').trim();
    });

    return this.parseProjectConfig(config);
  }

  parseProjectConfig(config) {
    const joomlaRoot = config.JOOMLA_ROOT;
    if (!joomlaRoot || !fs.existsSync(joomlaRoot)) {
      throw new Error(`JOOMLA_ROOT no válido: ${joomlaRoot}`);
    }

    // Procesar PACKAGE_OUTPUT_DIR
    let packageOutputDir = config.PACKAGE_OUTPUT_DIR || 'releases';
    if (!path.isAbsolute(packageOutputDir)) {
      packageOutputDir = path.join(this.systemConfig.projectPath, packageOutputDir);
    }

    return {
      joomlaRoot: path.resolve(joomlaRoot),
      projectName: config.PROJECT_NAME || 'unknown',
      components: {
        enabled: config.COMPONENTS_ENABLED !== 'false',
        srcDir: config.COMPONENTS_DIR ? path.join(this.systemConfig.projectPath, config.COMPONENTS_DIR) : null,
        destDir: null
      },
      modules: {
        site: {
          enabled: config.MODULES_ENABLED !== 'false',
          srcDir: config.MODULES_SITE_DIR ? path.join(this.systemConfig.projectPath, config.MODULES_SITE_DIR) : null,
          destDir: null
        },
        admin: {
          enabled: config.MODULES_ADMIN_ENABLED !== 'false' && config.MODULES_ENABLED !== 'false',
          srcDir: config.MODULES_ADMIN_DIR ? path.join(this.systemConfig.projectPath, config.MODULES_ADMIN_DIR) : null,
          destDir: null
        }
      },
      plugins: {
        enabled: config.PLUGINS_ENABLED !== 'false',
        srcDir: config.PLUGINS_DIR ? path.join(this.systemConfig.projectPath, config.PLUGINS_DIR) : null,
        destDir: path.join(joomlaRoot, 'plugins')
      },
      templates: {
        site: {
          enabled: config.TEMPLATES_ENABLED !== 'false',
          srcDir: config.TEMPLATES_SITE_DIR ? path.join(this.systemConfig.projectPath, config.TEMPLATES_SITE_DIR) : null,
          destDir: path.join(joomlaRoot, 'templates')
        },
        admin: {
          enabled: config.TEMPLATES_ADMIN_ENABLED !== 'false' && config.TEMPLATES_ENABLED !== 'false',
          srcDir: config.TEMPLATES_ADMIN_DIR ? path.join(this.systemConfig.projectPath, config.TEMPLATES_ADMIN_DIR) : null,
          destDir: path.join(joomlaRoot, 'administrator', 'templates')
        }
      },
      libraries: {
        enabled: config.LIBRARIES_ENABLED !== 'false',
        srcDir: config.LIBRARIES_DIR ? path.join(this.systemConfig.projectPath, config.LIBRARIES_DIR) : null,
        destDir: path.join(joomlaRoot, 'libraries')
      },
      packages: {
        enabled: config.PACKAGES_ENABLED !== 'false',
        srcDir: config.PACKAGES_DIR ? path.join(this.systemConfig.projectPath, config.PACKAGES_DIR) : null,
        destDir: path.join(joomlaRoot, 'administrator', 'manifests', 'packages')
      },
      media: {
        enabled: config.MEDIA_ENABLED !== 'false',
        srcDir: config.MEDIA_DIR ? path.join(this.systemConfig.projectPath, config.MEDIA_DIR) : null,
        destDir: path.join(joomlaRoot, 'media')
      },
      ignorePatterns: (config.IGNORE_PATTERNS || 'node_modules,dist,.git').split(',').map(s => s.trim()),
      autoSync: config.AUTO_SYNC !== 'false',
      createBackups: config.CREATE_BACKUPS === 'true',
      backupDir: config.BACKUP_DIR || '.sync-backups',
      packageOutputDir: packageOutputDir,
      componentEnabled: config.COMPONENTS_ENABLED !== 'false',
      modulesEnabled: config.MODULES_ENABLED !== 'false',
      modulesAdminEnabled: config.MODULES_ADMIN_ENABLED !== 'false' && config.MODULES_ENABLED !== 'false',
      pluginsEnabled: config.PLUGINS_ENABLED !== 'false',
      templatesEnabled: config.TEMPLATES_ENABLED !== 'false',
      templatesAdminEnabled: config.TEMPLATES_ADMIN_ENABLED !== 'false' && config.TEMPLATES_ENABLED !== 'false',
      librariesEnabled: config.LIBRARIES_ENABLED !== 'false',
      packagesEnabled: config.PACKAGES_ENABLED !== 'false',
      mediaEnabled: config.MEDIA_ENABLED !== 'false',
      componentsDir: config.COMPONENTS_DIR,
      modulesSiteDir: config.MODULES_SITE_DIR,
      modulesAdminDir: config.MODULES_ADMIN_DIR,
      pluginsDir: config.PLUGINS_DIR,
      templatesSiteDir: config.TEMPLATES_SITE_DIR,
      templatesAdminDir: config.TEMPLATES_ADMIN_DIR,
      librariesDir: config.LIBRARIES_DIR,
      packagesDir: config.PACKAGES_DIR
    };
  }

  getMappings() {
    const mappings = [];
    const { components, modules, plugins, templates, libraries, packages, media } = this.projectConfig;
    const { joomlaRoot } = this.projectConfig;
    const { projectPath } = this.systemConfig;

    // Componentes
    if (components.enabled && components.srcDir && fs.existsSync(components.srcDir)) {
      const projectName = this.projectConfig.projectName;
      const componentName = projectName.startsWith('com_') ? projectName : `com_${projectName}`;
      const componentDest = path.join(joomlaRoot, 'components', componentName);
      const administratorDest = path.join(joomlaRoot, 'administrator', 'components', componentName);
      const apiDest = path.join(joomlaRoot, 'api', 'components', componentName);
      const mediaDest = path.join(joomlaRoot, 'media', componentName);

      const adminSrc = path.join(components.srcDir, 'admin');
      const siteSrc = path.join(components.srcDir, 'site');
      const apiSrc = path.join(components.srcDir, 'api');
      const mediaSrc = path.join(components.srcDir, 'media');

      if (fs.existsSync(adminSrc)) {
        const adminEntries = fs.readdirSync(adminSrc);
        const firstAdminEntry = adminEntries.find(item => item !== 'language');
        adminEntries.forEach(entry => {
          if (entry === 'language') return;

          const src = path.join(adminSrc, entry);
          mappings.push({
            type: 'component-admin',
            name: `Componente administración (${componentName}/${entry})`,
            src,
            dest: path.join(administratorDest, entry),
            createDest: true,
            cleanupDirs: entry === firstAdminEntry ? [path.join(administratorDest, 'language')] : []
          });
        });

        const adminLanguageSrc = path.join(adminSrc, 'language');
        if (fs.existsSync(adminLanguageSrc)) {
          fs.readdirSync(adminLanguageSrc).forEach(tag => {
            const tagSrc = path.join(adminLanguageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;

            mappings.push({
              type: 'component-language-admin',
              name: `Idioma administración (${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'administrator', 'language', tag),
              createDest: true
            });
          });
        }
      }

      if (fs.existsSync(siteSrc)) {
        const siteEntries = fs.readdirSync(siteSrc);
        const firstSiteEntry = siteEntries.find(item => item !== 'language');
        siteEntries.forEach(entry => {
          if (entry === 'language') return;

          const src = path.join(siteSrc, entry);
          mappings.push({
            type: 'component-site',
            name: `Componente sitio (${componentName}/${entry})`,
            src,
            dest: path.join(componentDest, entry),
            createDest: true,
            cleanupDirs: entry === firstSiteEntry ? [path.join(componentDest, 'language')] : []
          });
        });

        const siteLanguageSrc = path.join(siteSrc, 'language');
        if (fs.existsSync(siteLanguageSrc)) {
          fs.readdirSync(siteLanguageSrc).forEach(tag => {
            const tagSrc = path.join(siteLanguageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;

            mappings.push({
              type: 'component-language-site',
              name: `Idioma sitio (${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'language', tag),
              createDest: true
            });
          });
        }
      }

      if (fs.existsSync(apiSrc)) {
        mappings.push({
          type: 'component-api',
          name: `Componente API (${componentName})`,
          src: apiSrc,
          dest: apiDest,
          createDest: true
        });
      }

      if (fs.existsSync(mediaSrc)) {
        mappings.push({
          type: 'component-media',
          name: `Componente media (${componentName})`,
          src: mediaSrc,
          dest: mediaDest,
          createDest: true
        });
      }

      const extensionName = projectName.startsWith('com_') ? projectName.substring(4) : projectName;
      const manifestCandidates = [
        path.join(components.srcDir, `${extensionName}.xml`),
        path.join(components.srcDir, `${projectName}.xml`)
      ];
      const manifestSrc = manifestCandidates.find(candidate => fs.existsSync(candidate));

      if (manifestSrc) {
        mappings.push({
          type: 'component-manifest',
          name: `Manifiesto (${componentName})`,
          src: manifestSrc,
          dest: path.join(administratorDest, path.basename(manifestSrc)),
          createDest: true
        });
      }
    }

    // Módulos Frontend
    if (modules.site.enabled && modules.site.srcDir && fs.existsSync(modules.site.srcDir)) {
      fs.readdirSync(modules.site.srcDir).forEach(moduleName => {
        const moduleSrc = path.join(modules.site.srcDir, moduleName);
        if (!fs.statSync(moduleSrc).isDirectory()) return;

        const moduleDest = path.join(joomlaRoot, 'modules', moduleName);
        const entries = fs.readdirSync(moduleSrc);
        const firstEntry = entries.find(entry => entry !== 'language');
        entries.forEach(entry => {
          if (entry === 'language') return;
          mappings.push({
            type: 'modules-site',
            name: `Módulo frontend (${moduleName}/${entry})`,
            src: path.join(moduleSrc, entry),
            dest: path.join(moduleDest, entry),
            createDest: true,
            cleanupDirs: entry === firstEntry ? [path.join(moduleDest, 'language')] : []
          });
        });

        const languageSrc = path.join(moduleSrc, 'language');
        if (fs.existsSync(languageSrc)) {
          fs.readdirSync(languageSrc).forEach(tag => {
            const tagSrc = path.join(languageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;
            mappings.push({
              type: 'module-language-site',
              name: `Idioma módulo frontend (${moduleName}/${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'language', tag),
              createDest: true
            });
          });
        }
      });
    }

    // Módulos Backend
    if (modules.admin.enabled && modules.admin.srcDir && fs.existsSync(modules.admin.srcDir)) {
      fs.readdirSync(modules.admin.srcDir).forEach(moduleName => {
        const moduleSrc = path.join(modules.admin.srcDir, moduleName);
        if (!fs.statSync(moduleSrc).isDirectory()) return;

        const moduleDest = path.join(joomlaRoot, 'administrator', 'modules', moduleName);
        const entries = fs.readdirSync(moduleSrc);
        const firstEntry = entries.find(entry => entry !== 'language');
        entries.forEach(entry => {
          if (entry === 'language') return;
          mappings.push({
            type: 'modules-admin',
            name: `Módulo backend (${moduleName}/${entry})`,
            src: path.join(moduleSrc, entry),
            dest: path.join(moduleDest, entry),
            createDest: true,
            cleanupDirs: entry === firstEntry ? [path.join(moduleDest, 'language')] : []
          });
        });

        const languageSrc = path.join(moduleSrc, 'language');
        if (fs.existsSync(languageSrc)) {
          fs.readdirSync(languageSrc).forEach(tag => {
            const tagSrc = path.join(languageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;
            mappings.push({
              type: 'module-language-admin',
              name: `Idioma módulo backend (${moduleName}/${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'administrator', 'language', tag),
              createDest: true
            });
          });
        }
      });
    }

    // Plugins
    if (plugins.enabled && plugins.srcDir && fs.existsSync(plugins.srcDir)) {
      fs.readdirSync(plugins.srcDir).forEach(group => {
        const groupSrc = path.join(plugins.srcDir, group);
        if (!fs.statSync(groupSrc).isDirectory()) return;

        const groupDest = path.join(plugins.destDir, group);
        fs.readdirSync(groupSrc).forEach(pluginName => {
          const pluginSrc = path.join(groupSrc, pluginName);
          if (!fs.statSync(pluginSrc).isDirectory()) return;

          const pluginDest = path.join(groupDest, pluginName);
          const pluginEntries = fs.readdirSync(pluginSrc);
          const firstPluginEntry = pluginEntries.find(entry => entry !== 'language');

          pluginEntries.forEach(entry => {
            if (entry === 'language') return;

            mappings.push({
              type: 'plugins',
              name: `Plugin (${group}/${pluginName}/${entry})`,
              src: path.join(pluginSrc, entry),
              dest: path.join(pluginDest, entry),
              createDest: true,
              cleanupDirs: entry === firstPluginEntry ? [path.join(pluginDest, 'language')] : []
            });
          });

          const pluginLanguageSrc = path.join(pluginSrc, 'language');
          if (fs.existsSync(pluginLanguageSrc)) {
            fs.readdirSync(pluginLanguageSrc).forEach(tag => {
              const tagSrc = path.join(pluginLanguageSrc, tag);
              if (!fs.statSync(tagSrc).isDirectory()) return;

              mappings.push({
                type: 'plugin-language',
                name: `Idioma plugin (${group}/${pluginName}/${tag})`,
                src: tagSrc,
                dest: path.join(joomlaRoot, 'administrator', 'language', tag),
                createDest: true
              });
            });
          }
        });
      });
    }

    // Plantillas Frontend
    if (templates.site.enabled && templates.site.srcDir && fs.existsSync(templates.site.srcDir)) {
      fs.readdirSync(templates.site.srcDir).forEach(templateName => {
        const templateSrc = path.join(templates.site.srcDir, templateName);
        if (!fs.statSync(templateSrc).isDirectory()) return;

        const templateDest = path.join(templates.site.destDir, templateName);
        const entries = fs.readdirSync(templateSrc);
        const firstEntry = entries.find(entry => entry !== 'language');
        entries.forEach(entry => {
          if (entry === 'language') return;
          mappings.push({
            type: 'templates-site',
            name: `Plantilla frontend (${templateName}/${entry})`,
            src: path.join(templateSrc, entry),
            dest: path.join(templateDest, entry),
            createDest: true,
            cleanupDirs: entry === firstEntry ? [path.join(templateDest, 'language')] : []
          });
        });

        const languageSrc = path.join(templateSrc, 'language');
        if (fs.existsSync(languageSrc)) {
          fs.readdirSync(languageSrc).forEach(tag => {
            const tagSrc = path.join(languageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;
            mappings.push({
              type: 'template-language-site',
              name: `Idioma plantilla frontend (${templateName}/${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'language', tag),
              createDest: true
            });
          });
        }
      });
    }

    // Plantillas Backend
    if (templates.admin.enabled && templates.admin.srcDir && fs.existsSync(templates.admin.srcDir)) {
      fs.readdirSync(templates.admin.srcDir).forEach(templateName => {
        const templateSrc = path.join(templates.admin.srcDir, templateName);
        if (!fs.statSync(templateSrc).isDirectory()) return;

        const templateDest = path.join(templates.admin.destDir, templateName);
        const entries = fs.readdirSync(templateSrc);
        const firstEntry = entries.find(entry => entry !== 'language');
        entries.forEach(entry => {
          if (entry === 'language') return;
          mappings.push({
            type: 'templates-admin',
            name: `Plantilla backend (${templateName}/${entry})`,
            src: path.join(templateSrc, entry),
            dest: path.join(templateDest, entry),
            createDest: true,
            cleanupDirs: entry === firstEntry ? [path.join(templateDest, 'language')] : []
          });
        });

        const languageSrc = path.join(templateSrc, 'language');
        if (fs.existsSync(languageSrc)) {
          fs.readdirSync(languageSrc).forEach(tag => {
            const tagSrc = path.join(languageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;
            mappings.push({
              type: 'template-language-admin',
              name: `Idioma plantilla backend (${templateName}/${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'administrator', 'language', tag),
              createDest: true
            });
          });
        }
      });
    }

    // Librerías
    if (libraries.enabled && libraries.srcDir && fs.existsSync(libraries.srcDir)) {
      mappings.push({
        type: 'libraries',
        name: 'Librerías',
        src: libraries.srcDir,
        dest: libraries.destDir,
        createDest: true
      });
    }

    // Paquetes
    if (packages.enabled && packages.srcDir && fs.existsSync(packages.srcDir)) {
      fs.readdirSync(packages.srcDir).forEach(packageName => {
        const packageSrc = path.join(packages.srcDir, packageName);
        if (!fs.statSync(packageSrc).isDirectory()) return;

        const packageDest = path.join(packages.destDir, packageName);
        const entries = fs.readdirSync(packageSrc);
        entries.forEach(entry => {
          if (entry === 'language') return;

          const entrySrc = path.join(packageSrc, entry);
          const entryStat = fs.statSync(entrySrc);
          const isManifest = entryStat.isFile() && entry.toLowerCase().endsWith('.xml');

          if (isManifest) {
            mappings.push({
              type: 'package-manifest',
              name: `Manifiesto paquete (${packageName}/${entry})`,
              src: entrySrc,
              dest: path.join(packages.destDir, entry),
              createDest: true
            });
            return;
          }

          mappings.push({
            type: 'packages',
            name: `Paquete (${packageName}/${entry})`,
            src: entrySrc,
            dest: path.join(packageDest, entry),
            createDest: true
          });
        });

        const languageSrc = path.join(packageSrc, 'language');
        if (fs.existsSync(languageSrc)) {
          fs.readdirSync(languageSrc).forEach(tag => {
            const tagSrc = path.join(languageSrc, tag);
            if (!fs.statSync(tagSrc).isDirectory()) return;
            mappings.push({
              type: 'package-language',
              name: `Idioma paquete (${packageName}/${tag})`,
              src: tagSrc,
              dest: path.join(joomlaRoot, 'language', tag),
              createDest: true
            });
          });
        }
      });
    }

    // Media
    if (media.enabled && media.srcDir && fs.existsSync(media.srcDir)) {
      mappings.push({
        type: 'media',
        name: 'Media',
        src: media.srcDir,
        dest: media.destDir,
        createDest: true
      });
    }

    return mappings;
  }
}

module.exports = ConfigLoader;
