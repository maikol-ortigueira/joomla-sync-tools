const fs = require('fs');
const path = require('path');
const xml2js = require('xml2js');

class ManifestUpdater {
  constructor(logger) {
    this.logger = logger;
  }

  /**
   * Extrae los nombres de ZIPs del manifest usando XML parsing
   * Los comentarios XML se ignoran automáticamente
   * @param {string} manifestPath - Ruta completa del archivo manifest XML
   * @returns {Promise<Array>} Array de nombres de ZIP (ej: ['com_ext.zip', 'mod_ext.zip'])
   */
  async extractZipNamesFromManifest(manifestPath) {
    try {
      const manifestContent = fs.readFileSync(manifestPath, 'utf8');
      const parser = new xml2js.Parser();
      const manifest = await parser.parseStringPromise(manifestContent);

      // Navegar a extension -> files -> file
      const files = manifest.extension?.files?.[0]?.file;
      
      if (!Array.isArray(files)) {
        return [];
      }

      // Extraer los nombres de ZIP del contenido de cada elemento <file>
      return files.map(file => {
        // file puede ser { $: {...}, _: 'filename.zip' } o { $: {...} }
        const zipName = file._ || file;
        return String(zipName).trim();
      }).filter(name => name && name.endsWith('.zip'));

    } catch (err) {
      this.logger.debug(`Error parseando manifest ${manifestPath}: ${err.message}`);
      return [];
    }
  }

  /**
   * Extrae información del archivo ZIP generado
   * @param {string} zipFilePath - Ruta completa del archivo ZIP
   * @returns {Object} {filename, version, extension}
   */
  extractVersionFromZipName(zipFilePath) {
    const fileName = path.basename(zipFilePath);
    const match = fileName.match(/^(.+?)\.v(.+?)\.zip$/i);
    
    if (match) {
      return {
        filename: fileName,
        name: match[1],
        version: match[2]
      };
    }
    
    return {
      filename: fileName,
      name: fileName.replace('.zip', ''),
      version: null
    };
  }

  compareSemanticVersions(left, right) {
    const leftParsed = this.parseSemanticVersion(left);
    const rightParsed = this.parseSemanticVersion(right);
    if (!leftParsed && !rightParsed) {
      return 0;
    }
    if (!leftParsed) {
      return -1;
    }
    if (!rightParsed) {
      return 1;
    }

    for (let i = 0; i < 4; i += 1) {
      const diff = (leftParsed.numbers[i] || 0) - (rightParsed.numbers[i] || 0);
      if (diff !== 0) {
        return diff > 0 ? 1 : -1;
      }
    }

    const leftPre = leftParsed.prerelease;
    const rightPre = rightParsed.prerelease;
    if (!leftPre && !rightPre) {
      return 0;
    }
    if (!leftPre) {
      return 1;
    }
    if (!rightPre) {
      return -1;
    }
    return this.comparePrerelease(leftPre, rightPre);
  }

  parseSemanticVersion(version) {
    const match = String(version || '').match(/^(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
    if (!match) {
      return null;
    }
    return {
      numbers: [
        Number(match[1]),
        Number(match[2]),
        Number(match[3] || 0),
        Number(match[4] || 0)
      ],
      prerelease: match[5] || null
    };
  }

  comparePrerelease(left, right) {
    const leftParts = String(left).split('.');
    const rightParts = String(right).split('.');
    const maxLength = Math.max(leftParts.length, rightParts.length);

    for (let i = 0; i < maxLength; i += 1) {
      const leftPart = leftParts[i];
      const rightPart = rightParts[i];
      if (leftPart === undefined) {
        return -1;
      }
      if (rightPart === undefined) {
        return 1;
      }
      if (leftPart === rightPart) {
        continue;
      }

      const leftNumber = Number(leftPart);
      const rightNumber = Number(rightPart);
      const leftIsNumber = Number.isInteger(leftNumber) && String(leftNumber) === leftPart;
      const rightIsNumber = Number.isInteger(rightNumber) && String(rightNumber) === rightPart;

      if (leftIsNumber && rightIsNumber) {
        return leftNumber > rightNumber ? 1 : -1;
      }
      if (leftIsNumber) {
        return -1;
      }
      if (rightIsNumber) {
        return 1;
      }
      return leftPart > rightPart ? 1 : -1;
    }

    return 0;
  }

  findMatchingZipCandidates(releasesDir, baseName) {
    return this.findAllZipFiles(releasesDir)
      .filter((zip) => zip.info.name === baseName)
      .map((zip) => zip.path);
  }

  selectPreferredZip(zipPaths = []) {
    const candidates = zipPaths
      .filter((zipPath) => fs.existsSync(zipPath))
      .map((zipPath) => {
        const info = this.extractVersionFromZipName(zipPath);
        const stats = fs.statSync(zipPath);
        return {
          path: zipPath,
          info,
          mtimeMs: stats.mtimeMs,
          hasSemanticVersion: Boolean(this.parseSemanticVersion(info.version))
        };
      });

    if (candidates.length === 0) {
      return null;
    }

    const semanticCandidates = candidates.filter((candidate) => candidate.hasSemanticVersion);
    const source = semanticCandidates.length > 0 ? semanticCandidates : candidates;
    const preferred = source.sort((left, right) => {
      if (left.hasSemanticVersion && right.hasSemanticVersion) {
        const versionComparison = this.compareSemanticVersions(left.info.version, right.info.version);
        if (versionComparison !== 0) {
          return versionComparison > 0 ? -1 : 1;
        }
      }
      if (left.mtimeMs !== right.mtimeMs) {
        return right.mtimeMs - left.mtimeMs;
      }
      return left.path.localeCompare(right.path);
    })[0];

    const reason = preferred.hasSemanticVersion
      ? `latest semantic version (${preferred.info.version})`
      : 'latest modification time';

    return {
      path: preferred.path,
      reason,
      version: preferred.info.version
    };
  }

  /**
   * Busca archivos ZIP en un directorio y sus subdirectorios
   * @param {string} releaseDir - Directorio de releases
   * @returns {Array} Array de objetos {path, info}
   */
  findAllZipFiles(releaseDir) {
    const zips = [];
    
    if (!fs.existsSync(releaseDir)) {
      return zips;
    }

    const walkDir = (dir) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      entries.forEach(entry => {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isDirectory()) {
          walkDir(fullPath);
        } else if (entry.name.endsWith('.zip')) {
          const info = this.extractVersionFromZipName(fullPath);
          zips.push({
            path: fullPath,
            info: info
          });
        }
      });
    };

    walkDir(releaseDir);
    return zips;
  }

  /**
   * Lee el manifest del package
   * @param {string} manifestPath - Ruta del archivo pkg_*.xml
   * @returns {Promise<string>} Contenido del XML
   */
  async readManifest(manifestPath) {
    try {
      return fs.readFileSync(manifestPath, 'utf8');
    } catch (err) {
      throw new Error(`Error al leer manifest: ${err.message}`);
    }
  }

  /**
   * Escribe el manifest actualizado
   * @param {string} manifestPath - Ruta del archivo pkg_*.xml
   * @param {string} content - Contenido del XML
   * @returns {Promise<void>}
   */
  async writeManifest(manifestPath, content) {
    try {
      fs.writeFileSync(manifestPath, content, 'utf8');
    } catch (err) {
      throw new Error(`Error al escribir manifest: ${err.message}`);
    }
  }

  /**
   * Actualiza la fecha de creación en el manifest
   * @param {string} xmlContent - Contenido del XML como string
   * @param {string} date - Fecha en formato YYYY-MM-DD (ej: '2026-12-09')
   * @returns {Object} {success, oldDate, newDate, updatedXml}
   */
  updateCreationDate(xmlContent, date) {
    // Buscar el elemento <creationDate>
    const pattern = /<creationDate>([^<]*)<\/creationDate>/;
    const match = xmlContent.match(pattern);
    
    let oldDate = null;
    if (match) {
      oldDate = match[1];
    }

    // Reemplazar con la nueva fecha
    const updated = xmlContent.replace(pattern, `<creationDate>${date}</creationDate>`);
    
    return {
      success: match !== null,
      oldDate: oldDate,
      newDate: date,
      updatedXml: updated
    };
  }

  /**
   * Actualiza la versión de un archivo en el manifest (usando regex)
   * @param {string} xmlContent - Contenido del XML como string
   * @param {string} fileId - ID del archivo (ej: 'com_mi_componente')
   * @param {string} newFileName - Nuevo nombre del archivo (ej: 'mi_componente.v1.0.0.zip')
   * @param {string} newVersion - Nueva versión (ej: '1.0.0')
   * @returns {Object} {success, oldFileName, newFileName, oldVersion, newVersion}
   */
  updateFileInManifest(xmlContent, fileId, newFileName, newVersion) {
    // Patrón más flexible que permite cualquier orden de atributos
    // y soporta comillas simples y dobles
    const escapedId = fileId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
      `<file\\s+([^>]*?id\\s*=\\s*["']${escapedId}["'].*?)>(.*?)<\\/file>`,
      'g'
    );

    let found = false;
    let oldFileName = null;
    let oldVersion = null;

    const updated = xmlContent.replace(pattern, (match, attrs, fileContent) => {
      found = true;
      oldFileName = fileContent.trim();
      
      // Extraer la versión actual del atributo version
      const versionMatch = attrs.match(/version\s*=\s*["']([^"']*?)["']/);
      if (versionMatch) {
        oldVersion = versionMatch[1];
      }

      // Actualizar o agregar el atributo version
      let updatedAttrs = attrs;
      if (versionMatch) {
        // Reemplazar versión existente
        updatedAttrs = updatedAttrs.replace(
          /version\s*=\s*["'][^"']*?["']/,
          `version="${newVersion}"`
        );
      } else {
        // Agregar versión (después de type si existe, sino al final)
        updatedAttrs = updatedAttrs.replace(
          /(type\s*=\s*["'][^"']*?["'])/,
          `$1 version="${newVersion}"`
        ) || `${updatedAttrs} version="${newVersion}"`;
      }

      return `<file ${updatedAttrs}>${newFileName}</file>`;
    });

    return {
      success: found,
      oldFileName: oldFileName,
      newFileName: newFileName,
      oldVersion: oldVersion,
      newVersion: newVersion,
      updatedXml: updated
    };
  }

  /**
   * Obtiene todas las referencias de archivos del manifest
   * @param {string} xmlContent - Contenido del XML como string
   * @returns {Array} Array de {id, type, group, filename}
   */
  getFilesFromManifest(xmlContent) {
    const files = [];
    
    // Expresión regular más flexible para encontrar elementos <file>
    // Permite cualquier orden de atributos: id, type, group, version
    const fileRegex = /<file\s+([^>]+?)>(.*?)<\/file>/g;
    
    let match;
    while ((match = fileRegex.exec(xmlContent)) !== null) {
      const attrs = match[1];
      const content = match[2].trim();
      
      // Extraer atributos individuales (soporta comillas simples y dobles)
      const idMatch = attrs.match(/id\s*=\s*["']([^"']+)["']/);
      const typeMatch = attrs.match(/type\s*=\s*["']([^"']+)["']/);
      const groupMatch = attrs.match(/group\s*=\s*["']([^"']+)["']/);
      const versionMatch = attrs.match(/version\s*=\s*["']([^"']+)["']/);
      
      if (idMatch && typeMatch) {
        files.push({
          id: idMatch[1],
          type: typeMatch[1],
          group: groupMatch ? groupMatch[1] : null,
          filename: content,
          version: versionMatch ? versionMatch[1] : null
        });
      }
    }

    return files;
  }

  /**
   * Mapea archivos ZIP con IDs del manifest
   * @param {Array} zipFiles - Array de {path, info} desde findAllZipFiles
   * @param {Array} manifestFiles - Array de {id, type, group} desde getFilesFromManifest
   * @returns {Object} Map de {id: {zip, manifest}}
   */
  matchZipsWithManifest(zipFiles, manifestFiles) {
    const matches = {};

    manifestFiles.forEach(manifestFile => {
      const fileId = manifestFile.id;
      let bestMatch = null;
      let bestScore = -1;

      zipFiles.forEach(z => {
        const zipName = z.info.name.toLowerCase();
        const idLower = fileId.toLowerCase();
        
        // Dar mayor puntuación a matches exactos del ID
        if (zipName.includes(idLower)) {
          // Buscar exactamente el ID como parte del ZIP
          // Por ejemplo: plg_system_jce_filesystem_feap.v1.2.0.zip contiene jce_filesystem_feap
          const pattern = new RegExp(`\\b${idLower}\\b`);
          if (pattern.test(zipName)) {
            const score = idLower.length * 10; // Score muy alto
            if (score > bestScore) {
              bestScore = score;
              bestMatch = z;
            }
          }
        }
        
        // Para plugins, usar la estrategia de prefijo + grupo
        if (manifestFile.type === 'plugin' && manifestFile.group) {
          const prefix = `plg_${manifestFile.group}_`;
          if (zipName.startsWith(prefix)) {
            // El nombre del ZIP debe empezar con plg_[group]_
            const afterPrefix = zipName.substring(prefix.length);
            const idParts = idLower.split('_');
            
            // Buscar si las partes del ID aparecen después del prefijo
            if (idParts.every(part => afterPrefix.includes(part))) {
              // Si el ZIP contiene todos los IDs, es un buen match
              const score = 100 + idLower.length;
              if (score > bestScore) {
                bestScore = score;
                bestMatch = z;
              }
            }
          }
        }
        
        // Para componentes
        if (manifestFile.type === 'component' && zipName.startsWith('com_')) {
          const afterPrefix = zipName.substring(4); // com_
          const idParts = idLower.split('_');
          
          if (idParts.every(part => afterPrefix.includes(part))) {
            const score = 100 + idLower.length;
            if (score > bestScore) {
              bestScore = score;
              bestMatch = z;
            }
          }
        }
      });

      if (bestMatch && bestScore >= 0) {
        matches[fileId] = {
          zipInfo: bestMatch.info,
          manifestFile: manifestFile
        };
      }
    });

    return matches;
  }

  /**
   * Actualiza automáticamente el manifest con las versiones de los ZIPs generados
   * @param {string} manifestPath - Ruta del archivo pkg_*.xml
   * @param {string} releaseDir - Directorio donde están los ZIPs generados
   * @param {string} creationDate - Fecha de creación opcional (YYYY-MM-DD). Si no se proporciona, usa la fecha actual
   * @returns {Promise<Object>} {success, updated, errors, details}
   */
  async updateManifestWithZipVersions(manifestPath, releaseDir, creationDate = null) {
    const result = {
      success: false,
      updated: [],
      errors: [],
      details: [],
      dateUpdated: false
    };

    try {
      // Validar que el manifest existe
      if (!fs.existsSync(manifestPath)) {
        result.errors.push(`Manifest no encontrado: ${manifestPath}`);
        return result;
      }

      // Buscar todos los ZIPs
      const zipFiles = this.findAllZipFiles(releaseDir);
      
      if (zipFiles.length === 0) {
        result.errors.push(`No se encontraron archivos ZIP en: ${releaseDir}`);
        return result;
      }

      // Leer manifest
      let xmlContent = await this.readManifest(manifestPath);
      const manifestFiles = this.getFilesFromManifest(xmlContent);

      if (manifestFiles.length === 0) {
        result.errors.push('El manifest no contiene referencias de archivos');
        return result;
      }

      // Mapear ZIPs con archivos del manifest
      const matches = this.matchZipsWithManifest(zipFiles, manifestFiles);

      // Actualizar manifest con nuevas versiones
      let updatedCount = 0;
      let currentXml = xmlContent;

      Object.entries(matches).forEach(([fileId, match]) => {
        const { zipInfo, manifestFile } = match;
        
        try {
          const updateResult = this.updateFileInManifest(
            currentXml,
            fileId,
            zipInfo.filename,
            zipInfo.version
          );

          if (updateResult.success) {
            updatedCount++;
            currentXml = updateResult.updatedXml;
            
            result.updated.push({
              id: fileId,
              oldVersion: manifestFile.version,
              newVersion: zipInfo.version,
              filename: zipInfo.filename
            });
            
            result.details.push(
              `✓ ${fileId}: v${manifestFile.version || '?'} → v${zipInfo.version} (${zipInfo.filename})`
            );
          } else {
            result.errors.push(`No se pudo actualizar: ${fileId}`);
          }
        } catch (err) {
          result.errors.push(`Error al actualizar ${fileId}: ${err.message}`);
        }
      });

      // Actualizar fecha de creación si se proporciona o usar la fecha actual
      const dateToUpdate = creationDate || this.getFormattedDate();
      const dateUpdateResult = this.updateCreationDate(currentXml, dateToUpdate);
      
      if (dateUpdateResult.success) {
        currentXml = dateUpdateResult.updatedXml;
        result.dateUpdated = true;
        result.details.push(
          `📅 Fecha de creación: ${dateUpdateResult.oldDate} → ${dateUpdateResult.newDate}`
        );
      }

      // NO guardar manifest en disco - solo actualizar lo que va dentro del ZIP
      // El manifest en repositorio debe mantener los wildcards para reutilizarlos
      // en cada empaquetado con valores actuales
      // await this.writeManifest(manifestPath, currentXml);

      result.success = updatedCount > 0 || result.dateUpdated;
      result.details.unshift(`Actualizando manifest: ${path.basename(manifestPath)}`);
      result.details.push(`Total actualizado: ${updatedCount} archivo(s)${result.dateUpdated ? ' + fecha' : ''}`);

      return result;

    } catch (err) {
      result.errors.push(`Error fatal: ${err.message}`);
      return result;
    }
  }

  /**
   * Obtiene la fecha actual en formato YYYY-MM-DD
   * @returns {string} Fecha formateada
   */
  getFormattedDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  syncPackageManifestEntries(xmlContent, entries) {
    const filesMatch = xmlContent.match(/<files\b[^>]*>[\s\S]*?<\/files>/);
    if (!filesMatch) {
      return {
        success: false,
        updatedXml: xmlContent,
        message: 'No se encontró el bloque <files> en el manifest'
      };
    }

    const openingTagMatch = filesMatch[0].match(/<files\b[^>]*>/);
    const openingTag = openingTagMatch ? openingTagMatch[0] : '<files>';
    const closingTag = '</files>';
    const body = entries
      .sort((a, b) => a.filename.localeCompare(b.filename))
      .map((entry) => `        ${this.buildPackageFileNode(entry)}`)
      .join('\n');
    const replacement = `${openingTag}\n${body}\n    ${closingTag}`;

    return {
      success: true,
      updatedXml: xmlContent.replace(filesMatch[0], replacement),
      message: `Entradas sincronizadas: ${entries.length}`
    };
  }

  buildPackageFileNode(entry) {
    const attrs = [
      `type="${entry.type}"`,
      `id="${entry.id}"`
    ];
    if (entry.group) {
      attrs.push(`group="${entry.group}"`);
    }
    if (entry.client) {
      attrs.push(`client="${entry.client}"`);
    }
    return `<file ${attrs.join(' ')}>${entry.filename}</file>`;
  }

  buildManifestEntriesFromPackages(results = []) {
    return results
      .filter((result) => result?.success && result?.path && result?.extensionInfo?.type !== 'package')
      .map((result) => {
        const zipFile = path.basename(result.path);
        const baseZipName = zipFile.replace(/\.v[^.]+(?:\.[^.]+)*\.zip$/i, '.zip');
        const id = baseZipName.replace(/\.zip$/i, '');
        const extensionInfo = result.extensionInfo || {};

        if (extensionInfo.type === 'plugin') {
          return {
            type: 'plugin',
            id,
            group: extensionInfo.group || null,
            filename: baseZipName
          };
        }

        if (extensionInfo.type === 'module') {
          return {
            type: 'module',
            id,
            client: extensionInfo.context === 'admin' ? 'administrator' : 'site',
            filename: baseZipName
          };
        }

        if (extensionInfo.type === 'template') {
          return {
            type: 'template',
            id,
            client: extensionInfo.context === 'admin' ? 'administrator' : 'site',
            filename: baseZipName
          };
        }

        return {
          type: extensionInfo.type || 'file',
          id,
          filename: baseZipName
        };
      });
  }

  /**
   * Busca automáticamente el manifest del package en la estructura del proyecto
   * @param {string} projectPath - Ruta del proyecto
   * @returns {string|null} Ruta del manifest o null si no encuentra
   */
  findPackageManifest(projectPath) {
    const possiblePaths = [
      path.join(projectPath, 'packages', 'mi_proyecto', 'pkg_mi_proyecto.xml'),
      path.join(projectPath, 'packages', 'pkg_mi_proyecto.xml'),
      path.join(projectPath, 'pkg_*.xml'),
      path.join(projectPath, 'packages', '**', 'pkg_*.xml')
    ];

    // Buscar directo
    for (const checkPath of possiblePaths) {
      if (!checkPath.includes('*')) {
        if (fs.existsSync(checkPath)) {
          return checkPath;
        }
      }
    }

    // Buscar recursivamente archivos pkg_*.xml
    const walkDir = (dir, maxDepth = 3, currentDepth = 0) => {
      if (currentDepth >= maxDepth || !fs.existsSync(dir)) {
        return null;
      }

      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        
        for (const entry of entries) {
          if (entry.name.match(/^pkg_.+\.xml$/)) {
            return path.join(dir, entry.name);
          }
          
          if (entry.isDirectory() && !entry.name.startsWith('.')) {
            const result = walkDir(path.join(dir, entry.name), maxDepth, currentDepth + 1);
            if (result) return result;
          }
        }
      } catch (err) {
        // Ignorar errores en lectura
      }

      return null;
    };

    return walkDir(projectPath);
  }
}

module.exports = ManifestUpdater;
