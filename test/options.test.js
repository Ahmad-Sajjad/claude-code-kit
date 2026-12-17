'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { parseArgs, UsageError, DEFAULT_TEAM_NAME } = require('../src/options');
const { run, tmpDir, snapshot, write } = require('../tools/helpers');

test('UAC-15: no options gives project scope, default name, no stack', () => {
  const o = parseArgs([]);
  assert.strictEqual(o.scope, 'project');
  assert.strictEqual(o.target, null);
  assert.strictEqual(o.stack, null);
  assert.strictEqual(o.name, DEFAULT_TEAM_NAME);
});

test('UAC-16: empty --name falls back to the default and says so', () => {
  const o = parseArgs(['--name', '']);
  assert.strictEqual(o.name, DEFAULT_TEAM_NAME);
  assert.match(o.nameNote, /Empty --name/);
  const o2 = parseArgs(['--name=   ']);
  assert.strictEqual(o2.name, DEFAULT_TEAM_NAME);
});

test('--key=value form works', () => {
  const o = parseArgs(['--scope=project', '--stack=python', '--name=Acme Inc']);
  assert.strictEqual(o.stack, 'python');
  assert.strictEqual(o.name, 'Acme Inc');
});

test('UAC-10: unknown option and bad values are rejected with valid values listed', () => {
  assert.throws(() => parseArgs(['--colour']), (e) => e instanceof UsageError && /Unknown option "--colour"/.test(e.message));
  assert.throws(() => parseArgs(['--scope', 'team']), /Bad --scope "team".*project, global/);
  assert.throws(() => parseArgs(['--stack', 'rails']), /Bad --stack "rails".*nextjs, nestjs, python/);
  assert.throws(() => parseArgs(['--scope']), /--scope needs a value/);
});

test('UAC-13: unknown --only part lists the valid parts', () => {
  assert.throws(() => parseArgs(['--only', 'agents,plugins']), /Bad --only part "plugins".*global, agents, skills, hooks, stack/);
  assert.throws(() => parseArgs(['--only', ',']), /Bad --only part/);
});

test('UAC-8: --stack and --target are refused with global scope', () => {
  assert.throws(() => parseArgs(['--scope', 'global', '--stack', 'nextjs']), /--stack only works with --scope project/);
  assert.throws(() => parseArgs(['--scope', 'global', '--target', '.']), /--target only works with --scope project/);
});

test('UAC-10: CLI exits 1, prints usage and writes nothing on bad input', () => {
  const dir = tmpDir();
  const r = run(['--scope', 'team', '--target', dir]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /Bad --scope "team"/);
  assert.match(r.err, /Usage: install/);
  assert.deepStrictEqual(snapshot(dir), {});
});

test('UAC-11: missing target folder or a file as target exits 1 and writes nothing', () => {
  const dir = tmpDir();
  const missing = path.join(dir, 'nope');
  let r = run(['--target', missing]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /does not exist/);
  const file = path.join(dir, 'file.txt');
  write(file, 'x');
  r = run(['--target', file]);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /is a file, not a folder/);
  assert.deepStrictEqual(snapshot(dir), { 'file.txt': 'x' });
});

test('UAC-12 (logic): Node older than 18 is refused', () => {
  const r = run([], { nodeVersion: '16.20.0', cwd: tmpDir() });
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /Node.js 18 or newer.*nodejs.org/);
});
