'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { run, tmpDir, read, write } = require('../tools/helpers');

test('UAC-9: private overlay replaces CLAUDE.md, adds an agent, sets the team name, and is announced', () => {
  const priv = tmpDir('cck-private-');
  write(path.join(priv, 'global', 'CLAUDE.md'), '# Private Policy\n');
  write(path.join(priv, 'agents', 'ops-engineer.md'), '---\nname: ops-engineer\n---\nOps at {{TEAM_NAME}}.\n');
  write(path.join(priv, 'kit.config.json'), JSON.stringify({ teamName: 'Example Co' }));
  write(path.join(priv, 'denylist.txt'), 'secretword\n');
  const dir = tmpDir();
  const r = run(['--target', dir], { privateDir: priv });
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /Private overlay: used/);
  assert.match(read(dir, '.claude', 'CLAUDE.md'), /# Private Policy/);
  assert.strictEqual(read(dir, '.claude', 'agents', 'ops-engineer.md').trim().split('\n').pop(), 'Ops at Example Co.');
  assert.match(read(dir, '.claude', 'agents', 'qa-engineer.md'), /at Example Co\./);
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'denylist.txt')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'kit.config.json')));
});

test('--name wins over the overlay team name', () => {
  const priv = tmpDir('cck-private-');
  write(path.join(priv, 'kit.config.json'), JSON.stringify({ teamName: 'Example Co' }));
  const dir = tmpDir();
  run(['--target', dir, '--name', 'Acme'], { privateDir: priv });
  assert.match(read(dir, '.claude', 'agents', 'qa-engineer.md'), /at Acme\./);
});

test('UAC-17: an empty overlay folder changes nothing and prints no overlay message', () => {
  const priv = tmpDir('cck-private-');
  const a = tmpDir();
  const b = tmpDir();
  const withEmpty = run(['--target', a], { privateDir: priv });
  run(['--target', b]);
  assert.doesNotMatch(withEmpty.out, /Private overlay/);
  assert.strictEqual(read(a, '.claude', 'CLAUDE.md'), read(b, '.claude', 'CLAUDE.md'));
  assert.strictEqual(read(a, '.claude', 'agents', 'qa-engineer.md'), read(b, '.claude', 'agents', 'qa-engineer.md'));
});

test('a broken kit.config.json gives a clear error', () => {
  const priv = tmpDir('cck-private-');
  write(path.join(priv, 'kit.config.json'), '{oops');
  const r = run(['--target', tmpDir()], { privateDir: priv });
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /Cannot read .*kit\.config\.json/);
});
