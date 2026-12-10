#!/usr/bin/env node

const http = require('http');
const https = require('https');
const url = require('url');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

class UpdateServer {
  constructor(options = {}) {
    this.port = options.port || 3000;
    this.hostname = options.hostname || '0.0.0.0';
    this.logger = options.logger || console;
    this.tokensFile = options.tokensFile || path.join(__dirname, '..', 'update-tokens.json');
    this.updatesDir = options.updatesDir || path.join(__dirname, '..', 'releases', 'updates');
    this.tokens = this.loadTokens();
  }

  /**
   * Carga los tokens desde archivo
   */
  loadTokens() {
    if (!fs.existsSync(this.tokensFile)) {
      this.logger.warn(`⚠️  Archivo de tokens no encontrado: ${this.tokensFile}`);
      return {};
    }

    try {
      const content = fs.readFileSync(this.tokensFile, 'utf8');
      return JSON.parse(content);
    } catch (err) {
      this.logger.error(`Error cargando tokens: ${err.message}`);
      return {};
    }
  }

  /**
   * Valida un token hasheado
   */
  validateToken(providedToken, hashedToken) {
    // Usar crypto.timingSafeEqual para evitar timing attacks
    try {
      return crypto.timingSafeEqual(
        Buffer.from(this.hashToken(providedToken)),
        Buffer.from(hashedToken)
      );
    } catch (err) {
      return false;
    }
  }

  /**
   * Genera hash de un token (simple SHA256 para almacenamiento)
   */
  hashToken(token) {
    return crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');
  }

  /**
   * Busca un usuario por token
   */
  findUserByToken(providedToken) {
    for (const [username, userData] of Object.entries(this.tokens)) {
      if (this.validateToken(providedToken, userData.token)) {
        return { username, ...userData };
      }
    }
    return null;
  }

  /**
   * Verifica si un usuario tiene acceso a una extensión
   */
  hasAccess(user, extension) {
    if (!user.access || user.access.length === 0) {
      return false;
    }
    return user.access.includes('*') || user.access.includes(extension);
  }

  /**
   * Log de acceso
   */
  logAccess(type, user, extension, ip, success = true) {
    const timestamp = new Date().toISOString();
    const status = success ? '✓' : '✗';
    this.logger.log(`[${timestamp}] ${status} ${type} | User: ${user || 'anon'} | Extension: ${extension || '-'} | IP: ${ip}`);
  }

  /**
   * Obtiene la IP del cliente
   */
  getClientIp(req) {
    return req.headers['x-forwarded-for']?.split(',')[0].trim() ||
           req.headers['x-real-ip'] ||
           req.connection.remoteAddress ||
           'unknown';
  }

  /**
   * Maneja solicitud GET de feed
   */
  handleGetFeed(req, res, queryParams, extension) {
    const clientIp = this.getClientIp(req);

    // Validar token
    const token = queryParams.token;
    if (!token) {
      this.logAccess('FEED_REQUEST', 'anon', extension, clientIp, false);
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Token requerido' }));
      return;
    }

    const user = this.findUserByToken(token);
    if (!user) {
      this.logAccess('FEED_REQUEST', 'invalid', extension, clientIp, false);
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Token inválido' }));
      return;
    }

    // Validar acceso
    if (!this.hasAccess(user, extension)) {
      this.logAccess('FEED_REQUEST', user.username, extension, clientIp, false);
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No tienes acceso a esta extensión' }));
      return;
    }

    // Buscar archivo de feed
    const feedFile = path.join(this.updatesDir, `${extension}.xml`);
    if (!fs.existsSync(feedFile)) {
      this.logAccess('FEED_REQUEST', user.username, extension, clientIp, false);
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Feed no encontrado' }));
      return;
    }

    // Servir feed
    try {
      const feed = fs.readFileSync(feedFile, 'utf8');
      this.logAccess('FEED_REQUEST', user.username, extension, clientIp, true);
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end(feed);
    } catch (err) {
      this.logAccess('FEED_REQUEST', user.username, extension, clientIp, false);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Error leyendo feed' }));
    }
  }

  /**
   * Maneja solicitud de descarga
   */
  handleDownload(req, res, queryParams, file) {
    const clientIp = this.getClientIp(req);
    const extension = this.extractExtensionFromFile(file);

    // Validar token
    const token = queryParams.token;
    if (!token) {
      this.logAccess('DOWNLOAD', 'anon', extension, clientIp, false);
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Token requerido' }));
      return;
    }

    const user = this.findUserByToken(token);
    if (!user) {
      this.logAccess('DOWNLOAD', 'invalid', extension, clientIp, false);
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Token inválido' }));
      return;
    }

    // Validar acceso
    if (!this.hasAccess(user, extension)) {
      this.logAccess('DOWNLOAD', user.username, extension, clientIp, false);
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No tienes acceso a esta extensión' }));
      return;
    }

    this.logAccess('DOWNLOAD', user.username, extension, clientIp, true);
    
    // Redirigir a GitHub
    const redirectUrl = `https://github.com/${user.username}/releases/download/${queryParams.release}/${file}`;
    res.writeHead(302, { 'Location': redirectUrl });
    res.end();
  }

  /**
   * Extrae el nombre de la extensión del nombre del archivo
   */
  extractExtensionFromFile(filename) {
    const match = filename.match(/^(pkg|com|mod|plg_[a-z]+|tpl|lib)_([a-z0-9_]+)/i);
    return match ? match[2] : 'unknown';
  }

  /**
   * Maneja solicitud de health check
   */
  handleHealth(req, res) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      timestamp: new Date().toISOString(),
      tokensLoaded: Object.keys(this.tokens).length
    }));
  }

  /**
   * Maneja solicitud de raíz
   */
  handleRoot(req, res) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
<!DOCTYPE html>
<html>
<head>
  <title>Joomla Update Server</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; }
    h1 { color: #333; }
    code { background: #f4f4f4; padding: 2px 6px; }
    .endpoint { margin: 20px 0; padding: 10px; background: #f9f9f9; border-left: 4px solid #0066cc; }
  </style>
</head>
<body>
  <h1>🚀 Joomla Update Server</h1>
  <p>Servidor de actualizaciones para extensiones Joomla alojadas en GitHub releases</p>
  
  <h2>Endpoints disponibles:</h2>
  
  <div class="endpoint">
    <h3>GET /health</h3>
    <p>Verificar estado del servidor</p>
    <code>curl https://tuservidor.com/health</code>
  </div>
  
  <div class="endpoint">
    <h3>GET /updates/EXTENSION.xml?token=TOKEN</h3>
    <p>Obtener feed de actualizaciones</p>
    <code>curl -H "Accept: application/xml" https://tuservidor.com/updates/miextension.xml?token=tu_token_aqui</code>
  </div>
  
  <div class="endpoint">
    <h3>GET /download/FILE?token=TOKEN&release=TAG</h3>
    <p>Descargar archivo (redirige a GitHub)</p>
    <code>curl -L https://tuservidor.com/download/pkg_miextension.v2.4.3.zip?token=tu_token_aqui&release=v2.4.3</code>
  </div>
  
  <hr>
  <p>📖 Para más información, consulta la documentación</p>
</body>
</html>
    `);
  }

  /**
   * Maneja solicitudes erróneas
   */
  handle404(req, res) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      error: 'Ruta no encontrada',
      path: req.url,
      method: req.method
    }));
  }

  /**
   * Crea el servidor HTTP
   */
  start() {
    const server = http.createServer((req, res) => {
      // Parsear URL
      const parsedUrl = url.parse(req.url, true);
      const pathname = parsedUrl.pathname;
      const queryParams = parsedUrl.query;

      // Log de solicitud
      this.logger.log(`→ ${req.method} ${pathname}`);

      // Routing
      if (pathname === '/' || pathname === '') {
        this.handleRoot(req, res);
      } else if (pathname === '/health') {
        this.handleHealth(req, res);
      } else if (pathname.startsWith('/updates/') && pathname.endsWith('.xml')) {
        const extension = pathname.replace('/updates/', '').replace('.xml', '');
        this.handleGetFeed(req, res, queryParams, extension);
      } else if (pathname.startsWith('/download/')) {
        const file = pathname.replace('/download/', '');
        this.handleDownload(req, res, queryParams, file);
      } else {
        this.handle404(req, res);
      }
    });

    server.listen(this.port, this.hostname, () => {
      this.logger.log(`\n✓ Servidor iniciado en http://${this.hostname}:${this.port}\n`);
      this.logger.log(`📋 Tokens cargados: ${Object.keys(this.tokens).length}\n`);
    });

    return server;
  }
}

// Si se ejecuta directamente
if (require.main === module) {
  const projectRoot = path.join(__dirname, '..');
  const configuredPort = Number.parseInt(process.env.PORT, 10);
  const configuredHostname = process.env.UPDATE_SERVER_HOSTNAME || process.env.HOST || '0.0.0.0';
  const configuredTokensFile = process.env.TOKENS_FILE
    ? path.resolve(projectRoot, process.env.TOKENS_FILE)
    : undefined;
  const configuredUpdatesDir = process.env.UPDATES_DIR
    ? path.resolve(projectRoot, process.env.UPDATES_DIR)
    : undefined;

  const server = new UpdateServer({
    port: Number.isNaN(configuredPort) ? 3000 : configuredPort,
    hostname: configuredHostname,
    tokensFile: configuredTokensFile,
    updatesDir: configuredUpdatesDir
  });

  server.start();

  // Manejo de señales
  process.on('SIGTERM', () => {
    console.log('SIGTERM recibido, cerrando...');
    process.exit(0);
  });

  process.on('SIGINT', () => {
    console.log('\nSIGINT recibido, cerrando...');
    process.exit(0);
  });
}

module.exports = UpdateServer;
