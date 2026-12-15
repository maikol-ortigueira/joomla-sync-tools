const assert = require('node:assert/strict');
const test = require('node:test');
const CustomStoragePublisher = require('../lib/release/publishers/custom-storage');

test('validates required custom storage context', () => {
  const publisher = new CustomStoragePublisher({
    uploadBaseUrl: '',
    publicBaseUrl: '',
    ref: ''
  });

  const errors = publisher.validate();
  assert.ok(errors.length >= 3);
});

test('extracts tag name and builds URLs', () => {
  const publisher = new CustomStoragePublisher({
    uploadBaseUrl: 'https://uploads.example.com/releases',
    publicBaseUrl: 'https://downloads.example.com/releases',
    ref: 'refs/tags/v1.2.3'
  });

  assert.equal(publisher.getTagName(), 'v1.2.3');
  assert.equal(
    publisher.buildUrl('https://downloads.example.com/releases', ['v1.2.3', 'modules/site/mod_demo.v1.2.3.zip']),
    'https://downloads.example.com/releases/v1.2.3/modules/site/mod_demo.v1.2.3.zip'
  );
});
