#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const https = require("https");

class ReleaseCreator {
  constructor() {
    this.owner = process.env.GITHUB_REPOSITORY?.split("/")[0] || "";
    this.repo = process.env.GITHUB_REPOSITORY?.split("/")[1] || "";
    this.token = process.env.GITHUB_TOKEN || "";
    this.ref = process.env.GITHUB_REF || "";
    this.eventName = process.env.GITHUB_EVENT_NAME || "";
    this.workspaceDir = process.env.GITHUB_WORKSPACE || process.cwd();

    this.releaseDir = path.join(
      process.env.PROJECT_WORKSPACE || this.workspaceDir,
      "releases",
    );
  }

  /**
   * Valida la configuración necesaria
   */
  validate() {
    const errors = [];

    if (!this.owner || !this.repo) {
      errors.push(
        "GITHUB_REPOSITORY no está configurado. Formato esperado: owner/repo",
      );
    }

    if (!this.token) {
      errors.push("GITHUB_TOKEN no está configurado");
    }

    if (!this.ref.startsWith("refs/tags/")) {
      errors.push(`Se esperaba un tag, pero se recibió: ${this.ref}`);
    }

    if (!fs.existsSync(this.releaseDir)) {
      errors.push(`Directorio de releases no encontrado: ${this.releaseDir}`);
    }

    if (errors.length > 0) {
      console.error("❌ Validación fallida:");
      errors.forEach((err) => console.error(`   - ${err}`));
      return false;
    }

    return true;
  }

  /**
   * Extrae el nombre de tag de la referencia
   */
  getTagName() {
    return this.ref.replace("refs/tags/", "");
  }

  /**
   * Busca todos los ZIPs en el directorio releases
   */
  findReleaseAssets() {
    const assets = [];

    console.log(`🔍 Buscando ZIPs en: ${this.releaseDir}`);

    if (!fs.existsSync(this.releaseDir)) {
      console.error(`❌ Directorio no existe: ${this.releaseDir}`);
      return assets;
    }

    const scanDir = (dir, basePath = "") => {
      try {
        const files = fs.readdirSync(dir, { withFileTypes: true });

        files.forEach((file) => {
          const fullPath = path.join(dir, file.name);
          const relativePath = path.join(basePath, file.name);

          if (file.isDirectory()) {
            scanDir(fullPath, relativePath);
          } else if (file.name.endsWith(".zip")) {
            assets.push({
              path: fullPath,
              name: relativePath,
              size: fs.statSync(fullPath).size,
            });
          }
        });
      } catch (err) {
        console.error(`⚠️  Error al leer directorio ${dir}: ${err.message}`);
      }
    };

    scanDir(this.releaseDir);
    console.log(`✓ Encontrados ${assets.length} archivo(s) ZIP`);
    return assets;
  }

  /**
   * Lee los manifiestos para generar notas de release
   */
  async generateReleaseNotes() {
    const tag = this.getTagName();
    const version = tag.replace(/^v/, "");

    const assets = this.findReleaseAssets();
    const extensionInfo = this.parseExtensionInfo(assets);

    const notes = [
      `# Release ${tag}`,
      "",
      `Released on ${new Date().toISOString().split("T")[0]}`,
      "",
      "## Included Extensions",
      "",
    ];

    extensionInfo.forEach((ext) => {
      notes.push(`- **${ext.name}** (${ext.type}) v${ext.version}`);
    });

    if (assets.length > 0) {
      notes.push("");
      notes.push("## Available Downloads");
      notes.push("");

      const byType = {};
      assets.forEach((asset) => {
        const type = this.getExtensionType(asset.name);
        if (!byType[type]) byType[type] = [];
        byType[type].push(asset);
      });

      Object.keys(byType)
        .sort()
        .forEach((type) => {
          notes.push(`### ${this.formatTypeName(type)}`);
          notes.push("");
          byType[type].forEach((asset) => {
            const sizeKb = (asset.size / 1024).toFixed(2);
            notes.push(`- ${asset.name} (${sizeKb} KB)`);
          });
          notes.push("");
        });
    }

    return notes.join("\n");
  }

  /**
   * Extrae información de las extensiones del nombre de archivo
   */
  parseExtensionInfo(assets) {
    const extensions = [];
    const seen = {};

    assets.forEach((asset) => {
      const filename = asset.name;

      // Patrón: com_name.vX.X.X.zip, mod_name.vX.X.X.zip, plg_type_name.vX.X.X.zip
      const match = filename.match(
        /^(components|modules|plugins)\/([a-z]+(?:_[a-z]+)*(?:_[a-z]+)?)\.(v[\d.]+)\.zip$/i,
      );

      if (match) {
        const [, folder, name, version] = match;
        const type = folder.replace(/s$/, ""); // Remover la 's' final
        const id = `${name}-${type}`;

        if (!seen[id]) {
          extensions.push({
            name: this.formatExtensionName(name),
            type: type,
            version: version.replace("v", ""),
            folder: folder,
          });
          seen[id] = true;
        }
      }
    });

    return extensions;
  }

  /**
   * Obtiene el tipo de extensión del nombre de archivo
   */
  getExtensionType(filename) {
    if (filename.startsWith("components/")) return "components";
    if (filename.startsWith("modules/")) return "modules";
    if (filename.startsWith("plugins/")) return "plugins";
    if (filename.startsWith("packages/")) return "packages";
    if (filename.startsWith("libraries/")) return "libraries";
    if (filename.startsWith("templates/")) return "templates";
    return "other";
  }

  /**
   * Formatea el nombre del tipo de extensión
   */
  formatTypeName(type) {
    const names = {
      components: "Components",
      modules: "Modules",
      plugins: "Plugins",
      packages: "Packages",
      libraries: "Libraries",
      templates: "Templates",
      other: "Other",
    };
    return names[type] || type;
  }

  /**
   * Formatea el nombre de una extensión
   */
  formatExtensionName(name) {
    return name
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  /**
   * Realiza una solicitud HTTP a la API de GitHub
   */
  makeGitHubRequest(method, path, body = null) {
    return new Promise((resolve, reject) => {
      const options = {
        hostname: "api.github.com",
        port: 443,
        path: path,
        method: method,
        headers: {
          Authorization: `token ${this.token}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "joomla-sync-tools",
          "Content-Type": "application/json",
        },
      };

      const req = https.request(options, (res) => {
        let data = "";

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve({
                status: res.statusCode,
                data: data ? JSON.parse(data) : null,
              });
            } catch (err) {
              reject(new Error(`Error parsing response: ${err.message}`));
            }
          } else {
            reject(new Error(`GitHub API error (${res.statusCode}): ${data}`));
          }
        });
      });

      req.on("error", reject);

      if (body) {
        req.write(JSON.stringify(body));
      }

      req.end();
    });
  }

  /**
   * Crea una release en GitHub
   */
  async createRelease(tag, body) {
    console.log(`📝 Creando release para tag: ${tag}`);

    const payload = {
      tag_name: tag,
      name: tag,
      body: body,
      draft: false,
      prerelease: false,
    };

    try {
      const response = await this.makeGitHubRequest(
        "POST",
        `/repos/${this.owner}/${this.repo}/releases`,
        payload,
      );

      console.log(`✅ Release creada exitosamente. ID: ${response.data.id}`);
      return response.data;
    } catch (err) {
      console.error(`❌ Error creando release: ${err.message}`);
      throw err;
    }
  }

  /**
   * Adjunta un archivo a una release
   */
  async uploadAsset(releaseId, assetPath, assetName) {
    console.log(`  ⬆️  Adjuntando: ${assetName}`);

    const fileContent = fs.readFileSync(assetPath);

    return new Promise((resolve, reject) => {
      const options = {
        hostname: "uploads.github.com",
        port: 443,
        path: `/repos/${this.owner}/${this.repo}/releases/${releaseId}/assets?name=${encodeURIComponent(assetName)}`,
        method: "POST",
        headers: {
          Authorization: `token ${this.token}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "joomla-sync-tools",
          "Content-Type": "application/zip",
          "Content-Length": fileContent.length,
        },
      };

      const req = https.request(options, (res) => {
        let data = "";

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(data));
            } catch (err) {
              reject(new Error(`Error parsing response: ${err.message}`));
            }
          } else {
            reject(new Error(`GitHub API error (${res.statusCode}): ${data}`));
          }
        });
      });

      req.on("error", reject);
      req.write(fileContent);
      req.end();
    });
  }

  /**
   * Adjunta todos los archivos de release a la release creada
   */
  async uploadAssets(releaseId, assets) {
    console.log(`📦 Adjuntando ${assets.length} archivo(s)...`);

    for (const asset of assets) {
      try {
        await this.uploadAsset(
          releaseId,
          asset.path,
          path.basename(asset.name),
        );
      } catch (err) {
        console.error(`❌ Error adjuntando ${asset.name}: ${err.message}`);
        throw err;
      }
    }

    console.log(`✅ Todos los archivos han sido adjuntados`);
  }

  /**
   * Ejecuta el proceso completo
   */
  async run() {
    console.log("🚀 Iniciando creación de release en GitHub...\n");

    if (!this.validate()) {
      process.exit(1);
    }

    try {
      const tag = this.getTagName();
      const assets = this.findReleaseAssets();

      if (assets.length === 0) {
        console.warn("⚠️  No se encontraron archivos ZIP para adjuntar");
      } else {
        console.log(`📂 ${assets.length} archivo(s) encontrado(s):`);
        assets.forEach((asset) => {
          console.log(`   - ${asset.name}`);
        });
      }

      const body = await this.generateReleaseNotes();
      console.log("\n📄 Notas de release generadas\n");

      const release = await this.createRelease(tag, body);

      if (assets.length > 0) {
        await this.uploadAssets(release.id, assets);
      }

      console.log("\n✨ ¡Release completada exitosamente!");
      console.log(`📌 URL: ${release.html_url}`);
    } catch (err) {
      console.error("\n❌ Error fatal:", err.message);
      process.exit(1);
    }
  }
}

// Ejecutar si se llama como script
if (require.main === module) {
  const creator = new ReleaseCreator();
  creator.run().catch((err) => {
    console.error("Error no capturado:", err);
    process.exit(1);
  });
}

module.exports = ReleaseCreator;
