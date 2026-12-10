const assert = require('node:assert/strict');
const test = require('node:test');
const {
  generateDownloadKey,
  hashDownloadKey,
  parseBearerToken,
  safeEqualText
} = require('../../lib/update-server/security');

test('download keys are random, URL-safe, and hashed with the pepper', () => {
  const first = generateDownloadKey();
  const second = generateDownloadKey();

  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
  assert.equal(hashDownloadKey(first, 'pepper-a'), hashDownloadKey(first, 'pepper-a'));
  assert.notEqual(hashDownloadKey(first, 'pepper-a'), hashDownloadKey(first, 'pepper-b'));
});

test('bearer token parsing and comparison are strict', () => {
  assert.equal(parseBearerToken('Bearer example-token'), 'example-token');
  assert.equal(parseBearerToken('Basic example-token'), '');
  assert.equal(safeEqualText('same', 'same'), true);
  assert.equal(safeEqualText('same', 'different'), false);
});
