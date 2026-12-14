#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const readline = require('readline');

class CICDSetup {
  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
  }

  question(query) {
    return new Promise((resolve) => this.rl.question(query, resolve));
  }

  async run() {
    console.log('\n🚀 GitHub Actions CI/CD Setup para Joomla Extensions\n');
    console.log('='.repeat(60));

    try {
      const projectName = (await this.question('📝 Nombre del proyecto (ej: mi_proyecto): ')).trim();
      const extensionsRoot = (await this.question('📁 Carpeta de extensiones relativa al repo [.] : ')).trim() || '.';

      const componentsDir = (await this.question('🔷 COMPONENTS_DIR (ej: components/mi_proyecto): ')).trim() || `components/${projectName}`;
      const pluginsDir = (await this.question('🔌 PLUGINS_DIR [plugins]: ')).trim() || 'plugins';
      const modulesSiteDir = (await this.question('📦 MODULES_SITE_DIR [modules/site]: ')).trim() || 'modules/site';
      const modulesAdminDir = (await this.question('📦 MODULES_ADMIN_DIR [modules/admin]: ')).trim() || 'modules/admin';
      const templatesSiteDir = (await this.question('🎨 TEMPLATES_SITE_DIR [templates/site]: ')).trim() || 'templates/site';
      const templatesAdminDir = (await this.question('🎨 TEMPLATES_ADMIN_DIR [templates/admin]: ')).trim() || 'templates/admin';
      const librariesDir = (await this.question('📚 LIBRARIES_DIR [libraries]: ')).trim() || 'libraries';
      const packagesDir = (await this.question('📋 PACKAGES_DIR [packages]: ')).trim() || 'packages';
      const mediaDir = (await this.question('🖼️ MEDIA_DIR [media]: ')).trim() || 'media';

      const workflowTemplate = fs.readFileSync(
        path.join(__dirname, '../templates/release.yml.template'),
        'utf8'
      );
      const extensionsTemplatePath = path.join(__dirname, '../templates/extensions-config.template.json');
      const extensionsTemplate = JSON.parse(fs.readFileSync(extensionsTemplatePath, 'utf8'));

      const extensionsConfig = {
        ...extensionsTemplate,
        projectName: projectName || extensionsTemplate.projectName,
        extensionsRoot,
        paths: {
          ...extensionsTemplate.paths,
          componentsDir,
          pluginsDir,
          modulesSiteDir,
          modulesAdminDir,
          templatesSiteDir,
          templatesAdminDir,
          librariesDir,
          packagesDir,
          mediaDir
        }
      };

      this.saveFile('.github/workflows/release.yml', workflowTemplate);
      this.saveFile('extensions-config.json', `${JSON.stringify(extensionsConfig, null, 2)}\n`);

      const envTemplatePath = path.join(__dirname, '../templates/.env.project-template');
      const envTemplate = fs.readFileSync(envTemplatePath, 'utf8');
      this.saveFile('.env', envTemplate);

      console.log('\n✅ Configuración completada!\n');
      console.log('📄 Archivos generados:');
      console.log('   - .github/workflows/release.yml');
      console.log('   - extensions-config.json');
      console.log('   - .env');
      console.log('\n📌 Próximos pasos:');
      console.log('   1. Editar .env y definir JOOMLA_ROOT');
      console.log('   2. Revisar extensions-config.json');
      console.log('   3. git add .github/workflows/release.yml extensions-config.json .env');
      console.log('   4. git commit -m "ci: Configurar pipeline de release"');
    } catch (error) {
      console.error(`❌ Error: ${error.message}`);
      process.exitCode = 1;
    } finally {
      this.rl.close();
    }
  }

  saveFile(relativePath, content) {
    const filePath = path.join(process.cwd(), relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Archivo guardado: ${filePath}`);
  }
}

if (require.main === module) {
  new CICDSetup().run();
}
