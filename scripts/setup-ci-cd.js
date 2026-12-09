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
    return new Promise(resolve => this.rl.question(query, resolve));
  }

  async run() {
    console.log('\n🚀 GitHub Actions CI/CD Setup para Joomla Extensions\n');
    console.log('='.repeat(60));

    try {
      // Obtener información del proyecto
      const projectName = await this.question('📝 Nombre del proyecto (ej: mi_proyecto): ');
      const owner = await this.question('👤 Propietario del repositorio (ej: tu_usuario): ');
      const repo = await this.question('📦 Nombre del repositorio (ej: mi_proyecto): ');

      console.log('\n📋 Extensiones del proyecto\n');

      // Componentes
      const components = await this.question('🔷 Componentes (nombre_carpeta,nombre_en_manifest - vacío si no): ');

      // Plugins
      console.log('  Formato: grupo:nombre_carpeta,nombre_en_manifest');
      console.log('  Ejemplo: system:mi_plugin,plg_system_mi_plugin');
      console.log('  Múltiples: separar por |');
      const plugins = await this.question('🔌 Plugins (vacío si no): ');

      // Módulos
      const modulesSite = await this.question('📦 Módulos Frontend (nombre_carpeta - vacío si no): ');
      const modulesAdmin = await this.question('📦 Módulos Backend (nombre_carpeta - vacío si no): ');

      // Templates
      const templatesSite = await this.question('🎨 Templates Frontend (nombre_carpeta - vacío si no): ');
      const templatesAdmin = await this.question('🎨 Templates Backend (nombre_carpeta - vacío si no): ');

      // Librerías
      const libraries = await this.question('📚 Librerías (nombre_carpeta - vacío si no): ');

      // Package
      const hasPackage = await this.question('📋 ¿Tiene package/distribución? (s/n): ');
      let packageConfig = '';
      if (hasPackage.toLowerCase() === 's' || hasPackage.toLowerCase() === 'y') {
        packageConfig = await this.question('  Nombre package (carpeta,nombre_en_manifest): ');
      }

      // Generar configuración
      const config = this.generateConfig({
        projectName,
        owner,
        repo,
        components,
        plugins,
        modulesSite,
        modulesAdmin,
        templatesSite,
        templatesAdmin,
        libraries,
        packageConfig
      });

      // Guardar archivo
      this.saveWorkflow(config);

      console.log('\n✅ Configuración completada!\n');
      console.log('📄 Archivo generado: .github/workflows/release.yml\n');
      console.log('📌 Próximos pasos:');
      console.log('   1. git add .github/');
      console.log('   2. git commit -m "ci: Configurar GitHub Actions CI/CD"');
      console.log('   3. git push');
      console.log('   4. git tag vX.X.X && git push origin vX.X.X\n');

    } catch (err) {
      console.error('❌ Error:', err.message);
      process.exit(1);
    } finally {
      this.rl.close();
    }
  }

  generateConfig(input) {
    const template = fs.readFileSync(
      path.join(__dirname, '../templates/release.yml.template'),
      'utf8'
    );

    // Reemplazar variables
    let config = template;
    
    config = config.replace('PROJECT_NAME: "mi_proyecto"', `PROJECT_NAME: "${input.projectName}"`);
    config = config.replace('OWNER: "tu_usuario"', `OWNER: "${input.owner}"`);
    config = config.replace('REPO: "mi_proyecto"', `REPO: "${input.repo}"`);
    
    config = config.replace('COMPONENTS: "mi_componente,com_mi_componente"', `COMPONENTS: "${input.components || ''}"`);
    config = config.replace('PLUGINS: "system:mi_plugin,plg_system_mi_plugin"', `PLUGINS: "${input.plugins || ''}"`);
    
    config = config.replace('MODULES_SITE: ""', `MODULES_SITE: "${input.modulesSite || ''}"`);
    config = config.replace('MODULES_ADMIN: ""', `MODULES_ADMIN: "${input.modulesAdmin || ''}"`);
    
    config = config.replace('TEMPLATES_SITE: ""', `TEMPLATES_SITE: "${input.templatesSite || ''}"`);
    config = config.replace('TEMPLATES_ADMIN: ""', `TEMPLATES_ADMIN: "${input.templatesAdmin || ''}"`);
    
    config = config.replace('LIBRARIES: ""', `LIBRARIES: "${input.libraries || ''}"`);
    config = config.replace('PACKAGE: "mi_proyecto,pkg_mi_proyecto"', `PACKAGE: "${input.packageConfig || ''}"`);

    return config;
  }

  saveWorkflow(config) {
    const workflowDir = path.join(process.cwd(), '.github', 'workflows');
    const workflowFile = path.join(workflowDir, 'release.yml');

    // Crear directorio si no existe
    if (!fs.existsSync(workflowDir)) {
      fs.mkdirSync(workflowDir, { recursive: true });
    }

    // Guardar archivo
    fs.writeFileSync(workflowFile, config, 'utf8');
    console.log(`✅ Archivo guardado: ${workflowFile}`);
  }
}

const setup = new CICDSetup();
setup.run().catch(err => {
  console.error('❌ Error fatal:', err.message);
  process.exit(1);
});
