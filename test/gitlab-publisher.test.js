const assert = require('node:assert/strict');
const test = require('node:test');
const GitLabPublisher = require('../lib/release/publishers/gitlab');

test('validates required gitlab context', () => {
  const publisher = new GitLabPublisher({
    apiBaseUrl: '',
    projectId: '',
    token: '',
    ref: ''
  });

  const errors = publisher.validate();
  assert.ok(errors.length >= 4);
});

test('extracts tag name from gitlab tag/ref', () => {
  const fromRef = new GitLabPublisher({
    apiBaseUrl: 'https://gitlab.example/api/v4',
    projectId: '123',
    token: 'token',
    ref: 'refs/tags/v1.2.3'
  });
  assert.equal(fromRef.getTagName(), 'v1.2.3');

  const fromTag = new GitLabPublisher({
    apiBaseUrl: 'https://gitlab.example/api/v4',
    projectId: '123',
    token: 'token',
    ref: 'v1.2.4'
  });
  assert.equal(fromTag.getTagName(), 'v1.2.4');
});
