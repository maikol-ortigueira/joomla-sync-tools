#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const https = require('https');

class UpdateFeedGenerator {
  constructor() {
    this.owner = process.env.GITHUB_REPOSITORY?.split('/')[0] || '';
    this.repo = process.env.GITHUB_REPOSITORY?.split('/')[1] || '';
    this.token = process.env.GITHUB_TOKEN || '';
    this.ref = process.env.GITHUB_REF || '';
    this.workspaceDir = process.env.GITHUB_WORKSPACE || process.cwd();
    this.publicBaseUrl = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    this.extensionName = process.env.EXTENSION_DISPLAY_NAME || 'Example Extension';
  }

  /**
   * Realiza una solicitud HTTP a la API de GitHub
   */
  makeGitHubRequest(path) {
    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'api.github.com',
        port: 443,
        path: path,
        method: 'GET',
        headers: {
          'Authorization': `token ${this.token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'joomla-sync-tools'
        }
      };

      const req = https.request(options, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(data ? JSON.parse(data) : null);
            } catch (err) {
              reject(new Error(`Error parsing response: ${err.message}`));
            }
          } else {
            reject(new Error(`GitHub API error (${res.statusCode}): ${data}`));
          }
        });
      });

      req.on('error', reject);
      req.end();
    });
  }

  /**
   * Obtiene todas las releases de GitHub
   */
  async getReleases() {
    console.log(`🔍 Obteniendo releases de GitHub: ${this.owner}/${this.repo}`);

    try {
      const releases = await this.makeGitHubRequest(
        `/repos/${this.owner}/${this.repo}/releases`
      );

      const validReleases = releases.filter(r => !r.draft && !r.prerelease);
      console.log(`✓ Encontradas ${validReleases.length} releases válidas`);
      return validReleases;
    } catch (err) {
      console.error(`❌ Error obteniendo releases: ${err.message}`);
      throw err;
    }
  }

  /**
   * Busca el ZIP del package en una release
   */
  findPackageZip(release, packageName) {
    const packagePrefix = `pkg_${packageName}`;
    
    return release.assets?.find(asset => 
      asset.name.startsWith(packagePrefix) && asset.name.endsWith('.zip')
    );
  }

  /**
   * Extrae la versión del nombre del archivo ZIP
   */
  extractVersion(filename) {
    const match = filename.match(/\.v([\d.]+)\.zip$/);
    return match ? match[1] : null;
  }

  /**
   * Genera un elemento update para Joomla
   */
  generateUpdateElement(release, packageName, downloadUrl) {
    const version = this.extractVersion(downloadUrl);

    return `    <update>
      <name>${this.escapeXml(this.extensionName)}</name>
      <version>${version}</version>
      <description>${this.escapeXml(release.body || 'Package update')}</description>
      <element>${this.escapeXml(packageName)}</element>
      <type>package</type>
      <client>site</client>
      <folder></folder>
      <downloads>
        <downloadurl type="full" format="zip">${this.escapeXml(downloadUrl)}</downloadurl>
      </downloads>
      <tags>
        <tag>updates</tag>
      </tags>
      <maintainer>${this.escapeXml(process.env.EXTENSION_MAINTAINER || 'Example Maintainer')}</maintainer>
      <maintainerurl>${this.escapeXml(process.env.EXTENSION_MAINTAINER_URL || 'https://example.com')}</maintainerurl>
      <category>${this.escapeXml(packageName)}</category>
      <opensource>0</opensource>
      <targetplatform name="joomla" version="4"/>
      <targetplatform name="joomla" version="5"/>
      <targetplatform name="joomla" version="6"/>
    </update>`;
  }

  /**
   * Genera el XML de feed de actualizaciones
   */
  generateFeed(releases, packageName) {
    const updateElements = [];

    for (const release of releases) {
      const packageZip = this.findPackageZip(release, packageName);
      
      if (packageZip) {
        const version = this.extractVersion(packageZip.name);
        const downloadUrl = `${this.publicBaseUrl}/joomla/${encodeURIComponent(packageName)}/releases/${encodeURIComponent(version)}/${encodeURIComponent(packageZip.name)}`;
        const updateElement = this.generateUpdateElement(
          release,
          packageName,
          downloadUrl
        );
        updateElements.push(updateElement);
      }
    }

    if (updateElements.length === 0) {
      console.warn('⚠️  No se encontraron ZIPs del package en las releases');
      return this.generateEmptyFeed();
    }

    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<updates>
${updateElements.join('\n')}
</updates>`;

    return feed;
  }

  /**
   * Genera un feed vacío (para cuando no hay releases)
   */
  generateEmptyFeed() {
    return `<?xml version="1.0" encoding="UTF-8"?>
<updates>
</updates>`;
  }

  /**
   * Obtiene el nombre del package desde el .env o manifest
   */
  getPackageName() {
    // Intentar leer del .env
    const envPath = path.join(this.workspaceDir, '.env');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      const projectMatch = envContent.match(/PROJECT_NAME\s*=\s*(.+)/);
      if (projectMatch) {
        return projectMatch[1].trim();
      }
    }

    // Si no, intentar leer del manifest del package
    const packagesDir = path.join(this.workspaceDir, 'packages');
    if (fs.existsSync(packagesDir)) {
      const entries = fs.readdirSync(packagesDir);
      for (const entry of entries) {
        const fullPath = path.join(packagesDir, entry);
        if (fs.statSync(fullPath).isDirectory()) {
          return entry; // Asume que el nombre de la carpeta es el nombre del package
        }
      }
    }

    return null;
  }

  /**
   * Guarda el feed en el directorio de salida
   */
  saveFeed(feed, packageName) {
    const updatesDir = path.join(this.workspaceDir, 'releases', 'updates');
    
    // Crear directorio si no existe
    if (!fs.existsSync(updatesDir)) {
      fs.mkdirSync(updatesDir, { recursive: true });
    }

    const feedFile = path.join(updatesDir, `${packageName}.xml`);
    fs.writeFileSync(feedFile, feed, 'utf8');
    
    console.log(`✓ Feed guardado: ${feedFile}`);
    return feedFile;
  }

  /**
   * Valida la configuración necesaria
   */
  validate() {
    const errors = [];

    if (!this.owner || !this.repo) {
      errors.push('GITHUB_REPOSITORY no está configurado. Formato: owner/repo');
    }

    if (!this.token) {
      errors.push('GITHUB_TOKEN no está configurado');
    }

    if (!this.publicBaseUrl) {
      errors.push('PUBLIC_BASE_URL no está configurado');
    }

    if (errors.length > 0) {
      console.error('❌ Validación fallida:');
      errors.forEach(err => console.error(`   - ${err}`));
      return false;
    }

    return true;
  }

  /**
   * Ejecuta el proceso completo
   */
  async run() {
    console.log('🚀 Generando feed de actualizaciones para Joomla...\n');

    if (!this.validate()) {
      process.exit(1);
    }

    try {
      // Obtener nombre del package
      const packageName = this.getPackageName();
      if (!packageName) {
        console.error('❌ No se pudo determinar el nombre del package');
        process.exit(1);
      }

      console.log(`📦 Package: ${packageName}\n`);

      // Obtener releases
      const releases = await this.getReleases();

      if (releases.length === 0) {
        console.warn('⚠️  No hay releases disponibles');
        const feed = this.generateEmptyFeed();
        this.saveFeed(feed, packageName);
        return;
      }

      // Generar feed
      const feed = this.generateFeed(releases, packageName);

      // Guardar feed
      const feedFile = this.saveFeed(feed, packageName);

      console.log('\n✨ Feed de actualizaciones generado exitosamente');
      console.log(`📄 Archivo: ${feedFile}`);
      console.log(`\n📌 URL para usar en manifest:`);
      console.log(`   ${this.publicBaseUrl}/joomla/${packageName}/updates.xml`);

    } catch (err) {
      console.error('\n❌ Error fatal:', err.message);
      process.exit(1);
    }
  }

  escapeXml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;');
  }
}

// Ejecutar si se llama como script
if (require.main === module) {
  const generator = new UpdateFeedGenerator();
  generator.run().catch(err => {
    console.error('Error no capturado:', err);
    process.exit(1);
  });
}

module.exports = UpdateFeedGenerator;
