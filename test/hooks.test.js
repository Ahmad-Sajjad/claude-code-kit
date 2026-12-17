'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const secrets = require('../kit/hooks/protect-secrets');
const danger = require('../kit/hooks/block-dangerous-commands');

const HOOKS = path.join(__dirname, '..', 'kit', 'hooks');
const tool = (tool_name, tool_input, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name, tool_input, ...extra });

// Runs a hook script the way Claude Code does: JSON on stdin, exit code back.
function runHook(script, stdin) {
  return spawnSync(process.execPath, [path.join(HOOKS, script)], { input: stdin, encoding: 'utf8' });
}

test('UAC-5: protect-secrets blocks secret files for read, edit and write tools', () => {
  for (const file of ['.env', '/app/.env.local', 'C:\\app\\.env.production', 'certs/server.pem', 'tls/private.key', 'config/credentials.json', 'credentials-prod.json', '~/.ssh/id_rsa']) {
    for (const t of ['Read', 'Edit', 'Write', 'MultiEdit']) {
      const r = secrets.decide(tool(t, { file_path: file }));
      assert.strictEqual(r.allow, false, `${t} ${file}`);
      assert.match(r.reason, /Blocked by protect-secrets/);
    }
  }
});

test('UAC-5: .env.example and normal files are allowed', () => {
  for (const file of ['.env.example', '.env.sample', 'src/env.ts', 'README.md', 'package.json', 'keys.md', 'id_rsa.pub', 'monkey.json', 'docs/environment.md']) {
    assert.strictEqual(secrets.decide(tool('Read', { file_path: file })).allow, true, file);
  }
});

test('UAC-5: shell commands that touch secret files are blocked, others allowed', () => {
  assert.strictEqual(secrets.decide(tool('Bash', { command: 'cat .env' })).allow, false);
  assert.strictEqual(secrets.decide(tool('PowerShell', { command: 'Get-Content .\\.env.local' })).allow, false);
  assert.strictEqual(secrets.decide(tool('Bash', { command: 'cp .env.example .env' })).allow, false);
  assert.strictEqual(secrets.decide(tool('Bash', { command: 'cat .env.example' })).allow, true);
  assert.strictEqual(secrets.decide(tool('Bash', { command: 'npm test && git status' })).allow, true);
  assert.strictEqual(secrets.decide(tool('Grep', { pattern: 'API_KEY', path: '.env' })).allow, false);
});

test('UAC-6: dangerous commands are blocked', () => {
  const blocked = [
    'rm -rf /',
    'rm -rf ~',
    'rm -fr $HOME',
    'sudo rm -r -f /',
    'cd /tmp && rm -rf /*',
    'rm -rf --no-preserve-root /x',
    'git push --force origin main',
    'git push -f origin master',
    'git push origin +main',
    'git push --force-with-lease origin main',
    'psql -c "DROP DATABASE app"',
    'echo "drop database prod;" | mysql',
    'Remove-Item -Recurse -Force C:\\',
    'Remove-Item -Recurse -Force $env:USERPROFILE',
  ];
  for (const command of blocked) {
    const r = danger.decide(tool('Bash', { command }));
    assert.strictEqual(r.allow, false, command);
    assert.match(r.reason, /Blocked by block-dangerous-commands/);
  }
});

test('UAC-6: normal commands are allowed', () => {
  const allowed = [
    'git push origin feature-x',
    'git push -u origin feature-main',
    'git push --force origin feature-x',
    'rm -rf node_modules',
    'rm -rf ./dist /tmp/build',
    'rm -rf ~/projects/old-app',
    'npm run build',
    'Remove-Item -Recurse -Force .\\dist',
    'echo "DROP TABLE is not DROP DATABASE"'.replace('DROP DATABASE', 'drop db'),
  ];
  for (const command of allowed) {
    assert.strictEqual(danger.decide(tool('Bash', { command }), { branchOf: () => 'feature-x' }).allow, true, command);
  }
});

test('UAC-6: git reset --hard is blocked on main, allowed on other branches', () => {
  const input = tool('Bash', { command: 'git reset --hard HEAD~1' });
  assert.strictEqual(danger.decide(input, { branchOf: () => 'main' }).allow, false);
  assert.strictEqual(danger.decide(input, { branchOf: () => 'feature-x' }).allow, true);
  assert.strictEqual(danger.decide(input, { branchOf: () => null }).allow, true);
});

test('UAC-18: empty or malformed input is allowed and does not crash', () => {
  for (const hook of [secrets, danger]) {
    for (const input of [null, undefined, 'text', 42, {}, { tool_name: 'Bash' }, { tool_name: 'Bash', tool_input: null }, { tool_name: 'Read', tool_input: { file_path: 7 } }]) {
      assert.strictEqual(hook.decide(input).allow, true, JSON.stringify(input));
    }
  }
});

test('hook scripts: exit 2 with a reason on stderr when blocking, exit 0 otherwise, exit 0 on bad JSON', () => {
  let r = runHook('protect-secrets.js', JSON.stringify(tool('Read', { file_path: '.env' })));
  assert.strictEqual(r.status, 2);
  assert.match(r.stderr, /protect-secrets/);
  r = runHook('protect-secrets.js', JSON.stringify(tool('Read', { file_path: 'README.md' })));
  assert.strictEqual(r.status, 0);
  r = runHook('block-dangerous-commands.js', JSON.stringify(tool('Bash', { command: 'git push --force origin main' })));
  assert.strictEqual(r.status, 2);
  assert.match(r.stderr, /force push/);
  for (const script of ['protect-secrets.js', 'block-dangerous-commands.js']) {
    assert.strictEqual(runHook(script, '').status, 0, `${script} empty`);
    assert.strictEqual(runHook(script, '{not json').status, 0, `${script} bad json`);
  }
});
