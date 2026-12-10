const crypto = require('crypto');

function generateDownloadKey() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashDownloadKey(key, pepper) {
  return crypto.createHmac('sha256', pepper).update(key).digest('hex');
}

function safeEqualText(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function parseBearerToken(header) {
  const match = /^Bearer\s+(.+)$/i.exec(header || '');
  return match ? match[1] : '';
}

function hashIp(ip, pepper) {
  return ip ? crypto.createHmac('sha256', pepper).update(ip).digest('hex').slice(0, 32) : null;
}

module.exports = {
  generateDownloadKey,
  hashDownloadKey,
  hashIp,
  parseBearerToken,
  safeEqualText
};
