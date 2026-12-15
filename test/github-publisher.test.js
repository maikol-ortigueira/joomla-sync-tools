const assert = require('node:assert/strict');
const test = require('node:test');
const GitHubPublisher = require('../lib/release/publishers/github');

test('validates required github context', () => {
  const publisher = new GitHubPublisher({
    owner: '',
    repo: '',
    token: '',
    ref: 'refs/heads/main'
  });

  const errors = publisher.validate();
  assert.ok(errors.length >= 3);
});

test('extracts tag name from github ref', () => {
  const publisher = new GitHubPublisher({
    owner: 'demo',
    repo: 'repo',
    token: 'token',
    ref: 'refs/tags/v1.2.3'
  });

  assert.equal(publisher.getTagName(), 'v1.2.3');
});
