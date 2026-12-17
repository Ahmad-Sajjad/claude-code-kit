'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { scan } = require('../src/check-private');
const { tmpDir, write } = require('../tools/helpers');

// Test values are built from parts so this file does not trip the scan itself.
const BRAND = 'Acme' + 'Corp';
const fakeRepo = () => {
  const root = tmpDir('cck-scan-');
  write(path.join(root, '.privacy.json'), JSON.stringify({ deny: [BRAND], allow: [{ file: 'LICENSE', contains: 'Copyright (c)' }] }));
  write(path.join(root, 'README.md'), '# Clean readme\nContact: someone@example.com\n');
  return root;
};

test('UAC-26: a clean repo passes', () => {
  assert.deepStrictEqual(scan(fakeRepo()), []);
});

test('UAC-26: denied word, email, keys and user paths are found with file and line', () => {
  const root = fakeRepo();
  write(path.join(root, 'kit', 'a.md'), ['line one', `Built by ${BRAND} staff`].join('\n'));
  write(path.join(root, 'src', 'b.js'), 'contact: jane.doe' + '@' + 'gmail.com');
  write(path.join(root, 'notes.txt'), [
    'sk-ant-' + 'api03-abcdefghijklmnop',
    'gh' + 'p_' + 'a'.repeat(36),
    'AKIA' + 'ABCDEFGHIJKLMNOP',
    'C:' + '\\Users\\' + 'jane\\project',
    '/Users' + '/jane/project',
    '/home' + '/jane/project',
  ].join('\n'));
  const rules = scan(root).map((f) => `${f.file}:${f.line}:${f.rule}`);
  assert.ok(rules.includes('kit/a.md:2:denied-word'), rules.join(', '));
  assert.ok(rules.includes('src/b.js:1:email'), rules.join(', '));
  for (const [line, rule] of [[1, 'anthropic-key'], [2, 'github-token'], [3, 'aws-key'], [4, 'windows-user-path'], [5, 'mac-user-path'], [6, 'linux-home-path']]) {
    assert.ok(rules.includes(`notes.txt:${line}:${rule}`), `${rule} missing: ${rules.join(', ')}`);
  }
});

test('UAC-26: config/private, .git and node_modules are skipped; allowed lines pass', () => {
  const root = fakeRepo();
  write(path.join(root, 'config', 'private', 'x.md'), `${BRAND} only`);
  write(path.join(root, '.git', 'x'), `${BRAND}`);
  write(path.join(root, 'node_modules', 'x', 'y.js'), `${BRAND}`);
  write(path.join(root, 'LICENSE'), `Copyright (c) 2026 ${BRAND}\n`);
  assert.deepStrictEqual(scan(root), []);
});

test('UAC-26: words in config/private/denylist.txt are also denied', () => {
  const root = fakeRepo();
  write(path.join(root, 'config', 'private', 'denylist.txt'), '# names\nZorblat\n');
  write(path.join(root, 'docs', 'a.md'), 'Asked by zorblat yesterday');
  const found = scan(root);
  assert.strictEqual(found.length, 1);
  assert.strictEqual(found[0].file, 'docs/a.md');
});
