'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { run, tmpDir, snapshot, read, write } = require('../tools/helpers');
const { START } = require('../src/claude-md-block');

const USER_SETTINGS = {
  theme: 'dark',
  permissions: { allow: ['Bash(npm test)'] },
  hooks: {
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node my-own-hook.js' }] }],
    PostToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'npx prettier --write' }] }],
  },
};

test('UAC-22: kit hooks merge into existing settings; every user key and hook is kept; no duplicates', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'settings.json'), JSON.stringify(USER_SETTINGS, null, 2));
  let r = run(['--target', dir]);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /~ update\s+\.claude\/settings\.json\s+\(kit hooks merged, your settings kept\)/);
  let s = JSON.parse(read(dir, '.claude', 'settings.json'));
  assert.strictEqual(s.theme, 'dark');
  assert.deepStrictEqual(s.permissions, USER_SETTINGS.permissions);
  assert.deepStrictEqual(s.hooks.PostToolUse, USER_SETTINGS.hooks.PostToolUse);
  assert.strictEqual(s.hooks.PreToolUse[0].hooks[0].command, 'node my-own-hook.js');
  assert.strictEqual(s.hooks.PreToolUse.length, 3);
  // a backup of the original settings was kept
  const [backup] = fs.readdirSync(path.join(dir, '.claude', 'backups'));
  assert.deepStrictEqual(JSON.parse(read(dir, '.claude', 'backups', backup, '.claude', 'settings.json')), USER_SETTINGS);

  r = run(['--target', dir]);
  s = JSON.parse(read(dir, '.claude', 'settings.json'));
  assert.strictEqual(s.hooks.PreToolUse.length, 3, 'installing twice does not add the hooks twice');
  assert.match(r.out, /Already up to date/);
});

test('global install points hooks at the absolute hooks folder', () => {
  const home = tmpDir();
  const r = run(['--scope', 'global'], { home, cwd: tmpDir() });
  assert.strictEqual(r.code, 0, r.err);
  const s = JSON.parse(read(home, '.claude', 'settings.json'));
  const expected = path.join(home, '.claude', 'hooks').split(path.sep).join('/');
  assert.strictEqual(s.hooks.PreToolUse[1].hooks[0].command, `node "${expected}/block-dangerous-commands.js"`);
});

test('UAC-14: invalid settings.json stops the install before anything is written', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'settings.json'), '{ "theme": "dark", }');
  const before = snapshot(dir);
  const r = run(['--target', dir]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /settings\.json is not valid JSON/);
  assert.match(r.err, /Nothing was changed/);
  assert.deepStrictEqual(snapshot(dir), before);
});

test('UAC-24: uninstall removes unchanged kit files, keeps changed ones, cleans settings and CLAUDE.md', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'settings.json'), JSON.stringify(USER_SETTINGS, null, 2));
  write(path.join(dir, '.claude', 'CLAUDE.md'), '# My notes\n');
  write(path.join(dir, 'src', 'app.js'), 'console.log(1)\n');
  run(['--target', dir, '--stack', 'python']);
  write(path.join(dir, '.claude', 'agents', 'qa-engineer.md'), 'my edited agent\n');

  const dry = run(['--target', dir, '--uninstall', '--dry-run']);
  assert.strictEqual(dry.code, 0);
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'backend-developer.md')), 'dry run removes nothing');

  const r = run(['--target', dir, '--uninstall']);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /! keep\s+\.claude\/agents\/qa-engineer\.md/);
  assert.strictEqual(read(dir, '.claude', 'agents', 'qa-engineer.md'), 'my edited agent\n');
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'agents', 'backend-developer.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'hooks')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'skills')));
  assert.ok(!fs.existsSync(path.join(dir, 'CLAUDE.md')), 'unchanged stack file removed');
  assert.strictEqual(read(dir, '.claude', 'CLAUDE.md'), '# My notes\n');
  assert.deepStrictEqual(JSON.parse(read(dir, '.claude', 'settings.json')), USER_SETTINGS);
  assert.ok(!fs.existsSync(path.join(dir, '.claude', '.kit-manifest.json')));
  assert.strictEqual(read(dir, 'src', 'app.js'), 'console.log(1)\n');
});

test('UAC-24: uninstall of a clean install leaves no .claude folder behind (except backups if any)', () => {
  const dir = tmpDir();
  run(['--target', dir]);
  const r = run(['--target', dir, '--uninstall']);
  assert.strictEqual(r.code, 0, r.err);
  assert.deepStrictEqual(snapshot(dir), {});
});

test('uninstall keeps a CLAUDE.md block the user edited', () => {
  const dir = tmpDir();
  run(['--target', dir]);
  const file = path.join(dir, '.claude', 'CLAUDE.md');
  write(file, read(file).replace('# Model Orchestration Policy', '# Model Orchestration Policy (edited)'));
  const r = run(['--target', dir, '--uninstall']);
  assert.match(r.out, /! keep\s+\.claude\/CLAUDE\.md/);
  assert.ok(read(file).includes(START));
});

test('uninstall with no manifest says so and changes nothing', () => {
  const dir = tmpDir();
  const r = run(['--target', dir, '--uninstall']);
  assert.strictEqual(r.code, 0);
  assert.match(r.out, /Nothing to uninstall/);
  assert.deepStrictEqual(snapshot(dir), {});
});
