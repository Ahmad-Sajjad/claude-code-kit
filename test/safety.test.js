'use strict';
// Tests for the pre-release review fixes: tampered manifests, broken markers, links, odd settings, hook edge cases.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { run, tmpDir, snapshot, read, write } = require('../tools/helpers');
const { START, END } = require('../src/claude-md-block');
const secrets = require('../kit/hooks/protect-secrets');
const danger = require('../kit/hooks/block-dangerous-commands');

const tool = (tool_name, tool_input) => ({ hook_event_name: 'PreToolUse', tool_name, tool_input });

test('uninstall ignores manifest entries outside the kit paths (tampered manifest)', () => {
  const outside = tmpDir();
  const victim = path.join(outside, 'victim.md');
  write(victim, 'keep me');
  const dir = path.join(outside, 'repo');
  fs.mkdirSync(dir);
  assert.strictEqual(run(['--target', dir]).code, 0);
  const mfile = path.join(dir, '.claude', '.kit-manifest.json');
  const m = JSON.parse(read(mfile));
  m.files['../victim.md'] = { sha256: m.files['.claude/agents/qa-engineer.md'].sha256, kind: 'file' };
  m.files['../../.claude/settings.json'] = { kind: 'settings' };
  m.files['.claude/agents/../../../victim.md'] = { kind: 'file' };
  fs.writeFileSync(mfile, JSON.stringify(m));
  const r = run(['--target', dir, '--uninstall']);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /\? ignored\s+\.\.\/victim\.md/);
  assert.strictEqual(read(victim), 'keep me');
});

test('a broken kit marker in CLAUDE.md stops the install instead of cutting the user text', () => {
  const dir = tmpDir();
  const file = path.join(dir, '.claude', 'CLAUDE.md');
  const text = `# My notes\n\n${START}\nhalf a block, END line deleted\n\nMore of my own notes.\n`;
  write(file, text);
  for (let i = 0; i < 2; i++) {
    const r = run(['--target', dir]);
    assert.strictEqual(r.code, 1);
    assert.match(r.err, /broken claude-code-kit block/);
    assert.strictEqual(read(file), text);
  }
  write(file, `${START}\na\n${END}\n${START}\nb\n${END}\n`);
  assert.strictEqual(run(['--target', dir]).code, 1, 'two blocks are refused too');
});

test('an edited kit block is kept unless --force, with a backup when replaced', () => {
  const dir = tmpDir();
  assert.strictEqual(run(['--target', dir]).code, 0);
  const file = path.join(dir, '.claude', 'CLAUDE.md');
  const edited = read(file).replace(END, `My own extra rule.\n${END}`);
  fs.writeFileSync(file, edited);
  let r = run(['--target', dir]);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /skip\s+\.claude\/CLAUDE\.md\s+\(you edited the kit block/);
  assert.strictEqual(read(file), edited);
  r = run(['--target', dir, '--force']);
  assert.match(r.out, /replace\s+\.claude\/CLAUDE\.md/);
  assert.doesNotMatch(read(file), /My own extra rule/);
});

test('the installer refuses to write through a symbolic link', (t) => {
  const outside = tmpDir();
  const target = path.join(outside, 'bashrc');
  write(target, 'export A=1\n');
  const dir = path.join(outside, 'repo');
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  try {
    fs.symlinkSync(target, path.join(dir, '.claude', 'CLAUDE.md'), 'file');
  } catch (e) {
    t.skip(`cannot create symlinks here (${e.code})`);
    return;
  }
  const r = run(['--target', dir]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /symbolic link/);
  assert.strictEqual(read(target), 'export A=1\n');
});

test('settings: a non-list hook event is refused on install and left alone on uninstall', () => {
  const dir = tmpDir();
  const file = path.join(dir, '.claude', 'settings.json');
  write(file, JSON.stringify({ hooks: { PreToolUse: { odd: true } } }));
  const before = read(file);
  const r = run(['--target', dir]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /"hooks\.PreToolUse" must be a list/);
  assert.strictEqual(read(file), before);
});

test('uninstall keeps a backup of files it cleans (settings with the user keys)', () => {
  const dir = tmpDir();
  write(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ theme: 'dark' }));
  assert.strictEqual(run(['--target', dir]).code, 0);
  const r = run(['--target', dir, '--uninstall']);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /Backups of the files that kept your own content/);
  assert.deepStrictEqual(JSON.parse(read(dir, '.claude', 'settings.json')), { theme: 'dark' });
  const backups = Object.keys(snapshot(path.join(dir, '.claude', 'backups')));
  assert.ok(backups.some((f) => /claude-code-kit-uninstall-.*\/\.claude\/settings\.json$/.test(f)), backups.join(','));
});

test('CRLF line endings do not make kit files look changed', () => {
  const dir = tmpDir();
  assert.strictEqual(run(['--target', dir]).code, 0);
  const agent = path.join(dir, '.claude', 'agents', 'qa-engineer.md');
  fs.writeFileSync(agent, read(agent).replace(/\n/g, '\r\n'));
  const r = run(['--target', dir, '--uninstall']);
  assert.match(r.out, /- remove\s+\.claude\/agents\/qa-engineer\.md/);
});

test('a project install into the home folder is refused', () => {
  const home = tmpDir();
  const r = run(['--target', home], { home });
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /home folder/);
  assert.deepStrictEqual(snapshot(home), {});
});

test('protect-secrets: globs, variables and Grep globs are caught; mentions are allowed', () => {
  for (const command of ['cat .e*', 'f=.env; cat $f', 'cat certs/*.pem', 'git add .env']) {
    assert.strictEqual(secrets.decide(tool('Bash', { command })).allow, false, command);
  }
  assert.strictEqual(secrets.decide(tool('Grep', { pattern: 'KEY', glob: '.env*' })).allow, false);
  assert.strictEqual(secrets.decide(tool('Glob', { pattern: '**/*.pem' })).allow, false);
  for (const command of ['echo .env >> .gitignore', 'git commit -m "ignore .env files"', 'ls -la', 'cat *.md']) {
    assert.strictEqual(secrets.decide(tool('Bash', { command })).allow, true, command);
  }
  assert.strictEqual(secrets.decide(tool('Grep', { pattern: 'KEY', glob: '*.ts' })).allow, true);
  assert.strictEqual(secrets.decide(tool('Glob', { pattern: '**/*' })).allow, true);
});

test('block-dangerous-commands: forms the first version missed', () => {
  const onMain = { branchOf: () => 'main' };
  const onFeature = { branchOf: () => 'feature-x' };
  const blockedOnMain = ['git push --force', 'git push -f', 'git push -f origin HEAD', 'git -C . push -f origin main', 'git push origin +HEAD:refs/heads/main'];
  for (const command of blockedOnMain) assert.strictEqual(danger.decide(tool('Bash', { command }), onMain).allow, false, command);
  for (const command of ['git push --force', 'git push -f origin HEAD']) assert.strictEqual(danger.decide(tool('Bash', { command }), onFeature).allow, true, command);
  for (const command of ['rm -rf build /', 'rm -rf "$HOME"', 'rm -rf "/"', 'rm -rf -- /', 'Remove-Item -Recurse ~\\', 'git -C x reset --hard']) {
    assert.strictEqual(danger.decide(tool('Bash', { command }), onMain).allow, false, command);
  }
  for (const command of ['git push -f origin fix/main', 'git commit -m "test drop database handling"', 'grep -rn "DROP DATABASE" migrations', 'rm -rf ./build']) {
    assert.strictEqual(danger.decide(tool('Bash', { command }), onFeature).allow, true, command);
  }
});
