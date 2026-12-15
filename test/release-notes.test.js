const assert = require('node:assert/strict');
const test = require('node:test');
const { generateReleaseNotes } = require('../lib/release/release-notes');

test('generates release notes grouped by extension type', () => {
  const notes = generateReleaseNotes({
    tag: 'v1.2.3',
    releasedOn: new Date('2026-01-02T00:00:00.000Z'),
    assets: [
      { name: 'components/com_demo.v1.2.3.zip', size: 1024 },
      { name: 'plugins/system/plg_system_demo.v1.2.3.zip', size: 2048 }
    ]
  });

  assert.match(notes, /# Release v1\.2\.3/);
  assert.match(notes, /Released on 2026-01-02/);
  assert.match(notes, /## Included Extensions/);
  assert.match(notes, /### Components/);
  assert.match(notes, /### Plugins/);
});
