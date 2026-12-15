const assert = require('node:assert/strict');
const test = require('node:test');
const GiteaPublisher = require('../lib/release/publishers/gitea');

test('validates required gitea context', () => {
  const publisher = new GiteaPublisher({
    apiBaseUrl: '',
    owner: '',
    repo: '',
    token: '',
    ref: 'refs/heads/main'
  });

  const errors = publisher.validate();
  assert.ok(errors.length >= 4);
});

test('extracts tag name from gitea ref', () => {
  const publisher = new GiteaPublisher({
    apiBaseUrl: 'https://gitea.example/api/v1',
    owner: 'demo',
    repo: 'repo',
    token: 'token',
    ref: 'refs/tags/v1.2.3'
  });

  assert.equal(publisher.getTagName(), 'v1.2.3');
});
