'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { upsertBlock, removeBlock, blockBody, START, END } = require('../src/claude-md-block');

test('insert into nothing, then replace in place', () => {
  const a = upsertBlock(null, 'v1');
  assert.strictEqual(a, `${START}\nv1\n${END}\n`);
  const b = upsertBlock('top\n\n' + a + '\nbottom\n', 'v2');
  assert.strictEqual(b, `top\n\n${START}\nv2\n${END}\n\nbottom\n`);
  assert.strictEqual(blockBody(b), 'v2');
});

test('append after user text', () => {
  assert.strictEqual(upsertBlock('mine\n\n\n', 'x'), `mine\n\n${START}\nx\n${END}\n`);
});

test('remove keeps user text, returns null when only the block was there', () => {
  assert.strictEqual(removeBlock(`top\n\n${START}\nx\n${END}\n\nbottom\n`), 'top\n\nbottom\n');
  assert.strictEqual(removeBlock(`${START}\nx\n${END}\n`), null);
  assert.strictEqual(removeBlock('no block\n'), 'no block\n');
});
