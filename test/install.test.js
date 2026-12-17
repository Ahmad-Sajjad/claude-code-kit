'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { run, tmpDir, snapshot, read, write } = require('../tools/helpers');
const { START, END } = require('../src/claude-md-block');

const AGENTS = ['backend-developer', 'chief-architect', 'code-reviewer', 'frontend-developer', 'qa-engineer', 'quick-assistant'];

test('UAC-1: project install adds policy block, 6 agents, the skill and a manifest', () => {
  const dir = tmpDir();
  const r = run(['--target', dir]);
  assert.strictEqual(r.code, 0, r.err);
  const claudeMd = read(dir, '.claude', 'CLAUDE.md');
  assert.ok(claudeMd.startsWith(START));
  assert.ok(claudeMd.trim().endsWith(END));
  assert.match(claudeMd, /# Model Orchestration Policy/);
  for (const a of AGENTS) assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', `${a}.md`)), a);
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'skills', 'parallel-feature', 'SKILL.md')));
  const manifest = JSON.parse(read(dir, '.claude', '.kit-manifest.json'));
  assert.strictEqual(Object.keys(manifest.files).length, 11);
  for (const h of ['protect-secrets.js', 'block-dangerous-commands.js']) assert.ok(fs.existsSync(path.join(dir, '.claude', 'hooks', h)), h);
  const settings = JSON.parse(read(dir, '.claude', 'settings.json'));
  assert.strictEqual(settings.hooks.PreToolUse.length, 2);
  assert.match(settings.hooks.PreToolUse[0].hooks[0].command, /node "\$\{CLAUDE_PROJECT_DIR\}\/\.claude\/hooks\/protect-secrets\.js"/);
  assert.match(r.out, /Summary: 11 added, 0 updated, 0 skipped, 0 unchanged/);
  assert.ok(!fs.existsSync(path.join(dir, 'CLAUDE.md')), 'no stack file without --stack');
});

test('UAC-2: --name fills every placeholder; default is "your company"', () => {
  const a = tmpDir();
  run(['--target', a, '--name', 'Acme']);
  const files = snapshot(path.join(a, '.claude'));
  for (const [rel, text] of Object.entries(files)) assert.ok(!text.includes('{{TEAM_NAME}}'), rel);
  assert.match(files['agents/qa-engineer.md'], /QA engineer at Acme\./);
  assert.match(files['agents/chief-architect.md'], /Architect for Acme\./);

  const b = tmpDir();
  run(['--target', b]);
  assert.match(read(b, '.claude', 'agents', 'qa-engineer.md'), /QA engineer at your company\./);
});

for (const stack of ['nextjs', 'nestjs', 'python']) {
  test(`UAC-3: --stack ${stack} writes the stack CLAUDE.md with its commands`, () => {
    const dir = tmpDir();
    const r = run(['--target', dir, '--stack', stack]);
    assert.strictEqual(r.code, 0, r.err);
    const text = read(dir, 'CLAUDE.md');
    assert.match(text, /^# Project: /);
    for (const word of ['Install', 'Lint', 'Test']) assert.match(text, new RegExp(word), `${stack}: ${word}`);
    assert.ok(text.split('\n').length < 120);
  });
}

test('UAC-8: global scope installs into <home>/.claude and nothing into the current folder', () => {
  const home = tmpDir();
  const cwd = tmpDir();
  const r = run(['--scope', 'global'], { home, cwd });
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(fs.existsSync(path.join(home, '.claude', 'agents', 'qa-engineer.md')));
  assert.ok(fs.existsSync(path.join(home, '.claude', 'CLAUDE.md')));
  assert.deepStrictEqual(snapshot(cwd), {});
});

test('UAC-19: user text in CLAUDE.md is kept, rerun replaces only the block', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'CLAUDE.md'), '# My notes\n\nAlways use tabs.\n');
  run(['--target', dir]);
  let text = read(dir, '.claude', 'CLAUDE.md');
  assert.ok(text.startsWith('# My notes\n\nAlways use tabs.\n'));
  assert.ok(text.includes(START));
  write(path.join(dir, '.claude', 'CLAUDE.md'), text + '\nMore notes.\n');
  run(['--target', dir, '--name', 'Acme']);
  text = read(dir, '.claude', 'CLAUDE.md');
  assert.ok(text.startsWith('# My notes'));
  assert.ok(text.trim().endsWith('More notes.'));
  assert.strictEqual(text.split(START).length, 2, 'exactly one block');
});

test('UAC-20: a changed file is skipped without --force, replaced with backup with --force', () => {
  const dir = tmpDir();
  run(['--target', dir]);
  const agent = path.join(dir, '.claude', 'agents', 'qa-engineer.md');
  write(agent, 'my own QA agent\n');
  let r = run(['--target', dir]);
  assert.match(r.out, /! skip\s+\.claude\/agents\/qa-engineer\.md.*--force/);
  assert.strictEqual(read(agent), 'my own QA agent\n');

  r = run(['--target', dir, '--force']);
  assert.match(r.out, /~ replace\s+\.claude\/agents\/qa-engineer\.md/);
  assert.notStrictEqual(read(agent), 'my own QA agent\n');
  const backupRoot = path.join(dir, '.claude', 'backups');
  const [backup] = fs.readdirSync(backupRoot);
  assert.match(backup, /^claude-code-kit-/);
  assert.strictEqual(read(backupRoot, backup, '.claude', 'agents', 'qa-engineer.md'), 'my own QA agent\n');
});

test('UAC-20: an existing project CLAUDE.md is not overwritten by --stack without --force', () => {
  const dir = tmpDir();
  write(path.join(dir, 'CLAUDE.md'), 'my project rules\n');
  const r = run(['--target', dir, '--stack', 'python']);
  assert.match(r.out, /! skip\s+CLAUDE\.md/);
  assert.strictEqual(read(dir, 'CLAUDE.md'), 'my project rules\n');
});

test('a kit file the user never edited is updated without --force', () => {
  const dir = tmpDir();
  run(['--target', dir]);
  const r = run(['--target', dir, '--name', 'Acme']);
  assert.match(r.out, /~ update\s+\.claude\/agents\/qa-engineer\.md/);
  assert.match(read(dir, '.claude', 'agents', 'qa-engineer.md'), /at Acme\./);
});

test('UAC-21: second install changes nothing and says already up to date', () => {
  const dir = tmpDir();
  run(['--target', dir]);
  const before = snapshot(dir);
  const r = run(['--target', dir]);
  assert.match(r.out, /Already up to date/);
  assert.match(r.out, /0 added, 0 updated, 0 skipped, 11 unchanged/);
  assert.deepStrictEqual(snapshot(dir), before);
});

test('UAC-23: --dry-run shows the same plan and writes nothing', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'CLAUDE.md'), 'notes\n');
  const before = snapshot(dir);
  const dry = run(['--target', dir, '--dry-run', '--stack', 'nextjs']);
  assert.strictEqual(dry.code, 0);
  assert.match(dry.out, /Dry run: nothing will be written/);
  assert.deepStrictEqual(snapshot(dir), before);
  const real = run(['--target', dir, '--stack', 'nextjs']);
  const lines = (s) => s.split('\n').filter((l) => /^ {2}[+~=!] /.test(l));
  assert.deepStrictEqual(lines(dry.out), lines(real.out));
});

test('--only installs just the picked parts', () => {
  const dir = tmpDir();
  const r = run(['--target', dir, '--only', 'agents,hooks']);
  assert.strictEqual(r.code, 0);
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'qa-engineer.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'CLAUDE.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'skills')));
});

test('UAC-25 (logic): target path with spaces works', () => {
  const parent = tmpDir();
  const dir = path.join(parent, 'My Projects', 'my app');
  fs.mkdirSync(dir, { recursive: true });
  const r = run(['--target', dir, '--stack', 'nestjs']);
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'qa-engineer.md')));
  assert.ok(fs.existsSync(path.join(dir, 'CLAUDE.md')));
});

test('a broken manifest stops the install with a clear message', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', '.kit-manifest.json'), '{ not json');
  const r = run(['--target', dir]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /Cannot read .*\.kit-manifest\.json/);
});
