#!/usr/bin/env node

require('dotenv').config();

const http = require('http');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { URL } = require('url');
const { createConfig } = require('../lib/update-server/config');
const { HttpError, notFound } = require('../lib/update-server/errors');
const GitHubClient = require('../lib/update-server/github-client');
const { hashIp, parseBearerToken, safeEqualText } = require('../lib/update-server/security');
const { UpdateService } = require('../lib/update-server/service');
const UpdateStore = require('../lib/update-server/store');

class UpdateServer {
  constructor(options = {}) {
    this.config = options.config || createConfig();
    this.logger = options.logger || console;
    this.store = options.store || new UpdateStore(this.config.databaseUrl);
    this.githubClient = options.githubClient || new GitHubClient(this.config.github);
    this.service = options.service || new UpdateService({
      config: this.config,
      store: this.store,
      githubClient: this.githubClient
    });
    this.server = null;
  }

  start() {
    this.server = http.createServer((request, response) => {
      this.handle(request, response).catch((error) => {
        this.handleError(error, request, response);
      });
    });
    this.server.listen(this.config.port, this.config.host, () => {
      this.logger.log(`Joomla update server listening on http://${this.config.host}:${this.config.port}`);
    });
    return this.server;
  }

  async stop() {
    if (this.server) {
      await new Promise((resolve) => this.server.close(resolve));
    }
    await this.store.close();
  }

  async handle(request, response) {
    const url = new URL(request.url, 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean);
    this.logger.log(`${request.method} ${url.pathname}`);

    if (request.method === 'GET' && url.pathname === '/health/live') {
      return sendJson(response, 200, { status: 'ok' });
    }
    if (request.method === 'GET' && url.pathname === '/health/ready') {
      await this.store.health();
      return sendJson(response, 200, { status: 'ready' });
    }

    if ((request.method === 'GET' || request.method === 'HEAD')
      && parts.length === 3
      && parts[0] === 'joomla'
      && parts[2] === 'updates.xml') {
      const xml = await this.service.getFeed(decodeURIComponent(parts[1]));
      response.writeHead(200, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : xml);
      return;
    }

    if ((request.method === 'GET' || request.method === 'HEAD')
      && parts.length === 3
      && parts[0] === 'joomla'
      && parts[2] === 'changelog.xml') {
      const xml = await this.service.getChangelogFeed(decodeURIComponent(parts[1]));
      response.writeHead(200, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : xml);
      return;
    }

    if ((request.method === 'GET' || request.method === 'HEAD')
      && parts.length === 5
      && parts[0] === 'joomla'
      && parts[2] === 'releases') {
      return this.handleDownload(request, response, url, parts);
    }

    if (url.pathname.startsWith('/api/v1/')) {
      this.requireAdmin(request);
      return this.handleAdmin(request, response, url, parts);
    }

    throw notFound();
  }

  async handleDownload(request, response, url, parts) {
    const slug = decodeURIComponent(parts[1]);
    const version = decodeURIComponent(parts[3]);
    const asset = decodeURIComponent(parts[4]);
    const key = url.searchParams.get('download_key') || '';
    const ipHash = hashIp(this.clientIp(request), this.config.hashPepper);
    let authorization = null;

    try {
      authorization = await this.service.authorizeDownload(slug, version, asset, key);
      if (request.method === 'HEAD') {
        const disposition = this.contentDisposition(asset);
        response.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': disposition,
          'X-Content-Type-Options': 'nosniff'
        });
        response.end();
      } else {
        const result = await this.service.download(slug, version, asset, key);
        this.copyGitHubHeaders(result.response, response, asset);
        response.statusCode = 200;
        await pipeline(Readable.fromWeb(result.response.body), response);
      }
      await this.safeRecordDownload(authorization, 'downloaded', ipHash);
    } catch (error) {
      await this.safeRecordDownload(authorization, 'denied', ipHash);
      throw error;
    }
  }

  async handleAdmin(request, response, url, parts) {
    const idempotencyKey = request.headers['idempotency-key'];
    if (request.method === 'POST' && url.pathname === '/api/v1/extensions') {
      const input = await readJson(request);
      const result = await this.service.idempotent('extensions:create', idempotencyKey, input,
        () => this.service.createOrUpdateExtension(input));
      return sendJson(response, result.replayed ? 200 : 201, result);
    }
    if (request.method === 'POST' && parts.length === 5
      && parts[0] === 'api' && parts[1] === 'v1' && parts[2] === 'extensions'
      && parts[4] === 'releases') {
      const input = await readJson(request);
      const slug = decodeURIComponent(parts[3]);
      const result = await this.service.idempotent(`releases:create:${slug}`, idempotencyKey, input,
        () => this.service.createOrUpdateRelease(slug, input));
      return sendJson(response, result.replayed ? 200 : 201, result);
    }
    if (request.method === 'POST' && url.pathname === '/api/v1/licenses') {
      const input = await readJson(request);
      const result = await this.service.idempotent('licenses:create', idempotencyKey, input,
        () => this.service.createLicense(input));
      return sendJson(response, result.replayed ? 200 : 201, result);
    }
    if (request.method === 'GET' && url.pathname === '/api/v1/licenses') {
      return sendJson(response, 200, await this.service.listLicenses({
        accountId: url.searchParams.get('accountId'),
        extension: url.searchParams.get('extension')
      }));
    }
    if (request.method === 'GET' && parts.length === 4
      && parts[2] === 'licenses') {
      return sendJson(response, 200, await this.service.getLicense(parts[3]));
    }
    if (request.method === 'PUT' && parts.length === 5
      && parts[2] === 'licenses' && parts[4] === 'expiration') {
      const input = await readJson(request);
      const result = await this.service.idempotent(`licenses:expiration:${parts[3]}`, idempotencyKey, input,
        () => this.service.setLicenseExpiration(parts[3], input.expiresAt));
      return sendJson(response, 200, result);
    }
    if (request.method === 'PUT' && parts.length === 5
      && parts[2] === 'licenses' && parts[4] === 'status') {
      const input = await readJson(request);
      const result = await this.service.idempotent(`licenses:status:${parts[3]}`, idempotencyKey, input,
        () => this.service.setLicenseStatus(parts[3], input.status, input.reason));
      return sendJson(response, 200, result);
    }
    if (request.method === 'POST' && parts.length === 5
      && parts[2] === 'licenses' && parts[4] === 'rotate') {
      const input = await readJson(request);
      const result = await this.service.idempotent(`licenses:rotate:${parts[3]}`, idempotencyKey, input,
        () => this.service.rotateLicense(parts[3]));
      return sendJson(response, 200, result);
    }
    throw notFound();
  }

  requireAdmin(request) {
    const token = parseBearerToken(request.headers.authorization);
    if (!token || !safeEqualText(token, this.config.serviceApiToken)) {
      const error = new Error('Invalid service credentials');
      error.status = 401;
      error.code = 'UNAUTHORIZED';
      throw error;
    }
  }

  clientIp(request) {
    const forwarded = request.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    return request.socket.remoteAddress || '';
  }

  copyGitHubHeaders(source, target, assetName) {
    for (const header of ['content-type', 'content-length', 'etag', 'last-modified']) {
      const value = source.headers.get(header);
      if (value) {
        target.setHeader(header, value);
      }
    }
    target.setHeader('Content-Disposition', this.contentDisposition(assetName));
    target.setHeader('X-Content-Type-Options', 'nosniff');
  }

  contentDisposition(assetName) {
    const safeName = String(assetName)
      .split('/')
      .pop()
      .replace(/[\r\n"]/g, '_');
    return `attachment; filename="${safeName}"`;
  }

  async safeRecordDownload(authorization, outcome, ipHash) {
    try {
      await this.store.recordDownload({
        licenseId: authorization && authorization.license && authorization.license.id,
        extensionId: authorization && authorization.extension && authorization.extension.id,
        releaseId: authorization && authorization.release && authorization.release.id,
        outcome,
        ipHash
      });
    } catch (error) {
      this.logger.error(`Unable to record download attempt: ${error.message}`);
    }
  }

  handleError(error, request, response) {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    const status = error instanceof HttpError ? error.status : (error.status || 500);
    if (status >= 500) {
      this.logger.error(error.stack || error.message);
    } else {
      this.logger.warn(error.message);
    }
    sendJson(response, status, {
      error: status >= 500 ? 'INTERNAL_ERROR' : (error.code || 'REQUEST_ERROR'),
      message: status >= 500 ? 'Unexpected server error' : error.message
    });
  }
}

async function readJson(request, maxBytes = 1_048_576) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error('Request body is too large');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    const error = new Error('Body must contain valid JSON');
    error.status = 400;
    throw error;
  }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

if (require.main === module) {
  const server = new UpdateServer();
  server.start();
  const shutdown = async () => {
    await server.stop();
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

module.exports = UpdateServer;
module.exports.readJson = readJson;
module.exports.sendJson = sendJson;
