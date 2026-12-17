#!/usr/bin/env node
'use strict';
// Claude Code PreToolUse hook (claude-code-kit): blocks reading or editing secret files.
// Input: hook JSON on stdin. Exit 2 + stderr = block. Exit 0 = allow.
// Bad or empty input is allowed, so a broken hook never stops normal work.
// This is a guardrail for common mistakes, not a sandbox: a command such as "grep -r KEY ."
// can still read a secret file without naming it. Pair it with permissions.deny rules.

const path = require('path');

const SAFE_ENV = new Set(['.env.example', '.env.sample', '.env.template', '.env.dist']);

function isSecretName(name) {
  const base = path.basename(String(name).replace(/\\/g, '/')).toLowerCase();
  if (!base) return false;
  if (SAFE_ENV.has(base)) return false;
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (base.endsWith('.pem') || base.endsWith('.key')) return true;
  if (/^credentials.*\.json$/.test(base)) return true;
  if (/^id_(rsa|ed25519|ecdsa|dsa)$/.test(base)) return true;
  return false;
}

const SAMPLE_SECRETS = ['.env', '.env.local', 'server.pem', 'server.key', 'credentials.json', 'id_rsa'];

function globToRegExp(glob) {
  const re = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp('^' + re + '$', 'i');
}

// A glob such as ".env*" or "*.pem" that targets secret files. Broad globs like "*" do not count.
function isSecretGlob(glob) {
  const base = path.basename(String(glob).replace(/\\/g, '/'));
  if (!/[*?]/.test(base) || /^[*?.]*$/.test(base)) return false;
  let re;
  try { re = globToRegExp(base); } catch { return false; }
  return SAMPLE_SECRETS.some((n) => re.test(n));
}

// Words in a shell command that look like file names, with variable assignments split off.
function commandTokens(command) {
  return String(command)
    .split(/[\s;&|<>()`"']+/)
    .map((t) => t.replace(/^[A-Za-z_][A-Za-z0-9_]*=/, '').replace(/^[=:]+/, ''))
    .filter(Boolean);
}

// Commands that only mention a secret file name: a commit message, or adding it to .gitignore.
function onlyMentions(part) {
  const w = part.trim().split(/\s+/);
  if (w[0] === 'git' && /^(commit|log|show|diff|check-ignore|status)$/.test(w[1] || '')) return true;
  if (/^(echo|printf|Add-Content|Out-File)$/i.test(w[0]) && /\.gitignore\b/.test(part)) return true;
  return false;
}

function decide(input) {
  if (!input || typeof input !== 'object') return { allow: true };
  const tool = input.tool_name;
  const ti = input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {};

  const paths = [];
  for (const key of ['file_path', 'notebook_path', 'path']) {
    if (typeof ti[key] === 'string') paths.push(ti[key]);
  }
  for (const p of paths) {
    if (isSecretName(p)) {
      return { allow: false, reason: `Blocked by protect-secrets: "${path.basename(p.replace(/\\/g, '/'))}" may hold secrets. Ask the user to check or edit it themselves.` };
    }
  }
  const globs = [ti.glob, tool === 'Glob' ? ti.pattern : null].filter((g) => typeof g === 'string');
  const secretGlob = globs.find(isSecretGlob);
  if (secretGlob) {
    return { allow: false, reason: `Blocked by protect-secrets: the pattern "${secretGlob}" matches files that may hold secrets. Ask the user to check them themselves.` };
  }
  if ((tool === 'Bash' || tool === 'PowerShell') && typeof ti.command === 'string') {
    let hit = null;
    for (const part of ti.command.split(/\s*(?:&&|\|\||;|\n)\s*/)) {
      if (onlyMentions(part)) continue;
      hit = commandTokens(part).find((t) => isSecretName(t) || isSecretGlob(t));
      if (hit) break;
    }
    if (hit) {
      return { allow: false, reason: `Blocked by protect-secrets: the command touches "${path.basename(hit.replace(/\\/g, '/'))}", which may hold secrets. Ask the user to run it themselves.` };
    }
  }
  return { allow: true };
}

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

async function main() {
  let input = null;
  try {
    input = JSON.parse(await readStdin());
  } catch {
    return 0;
  }
  const result = decide(input);
  if (result.allow) return 0;
  process.stderr.write(result.reason + '\n');
  return 2;
}

module.exports = { decide, isSecretName, isSecretGlob };

if (require.main === module) main().then((code) => { process.exitCode = code; });
