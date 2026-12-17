#!/usr/bin/env node
'use strict';
// Claude Code PreToolUse hook (claude-code-kit): blocks shell commands that can destroy work.
// Input: hook JSON on stdin. Exit 2 + stderr = block. Exit 0 = allow.
// Bad or empty input is allowed, so a broken hook never stops normal work.
// This is a guardrail for common mistakes, not a sandbox: a determined script can get around it.

const path = require('path');
const { execFileSync } = require('child_process');

const PROTECTED_BRANCHES = ['main', 'master'];

// A path that means "the whole disk" or "the whole home folder".
const ROOT_TARGET = /^(?:\/|\/\*|~|~[\\/]|~[\\/]\*|\$HOME|\$HOME\/|\$HOME\/\*|\$\{HOME\}|\$\{HOME\}\/|[A-Za-z]:|[A-Za-z]:[\\/]|[A-Za-z]:[\\/]\*|\$env:USERPROFILE[\\/]?|\$env:HOMEDRIVE[\\/]?|%USERPROFILE%[\\/]?)$/i;

// Words of one command, with surrounding quotes removed.
function words(part) {
  return (part.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((w) => w.replace(/^(["'])(.*)\1$/, '$2'));
}

// Drops leading "sudo", "env X=1" and similar wrappers.
function commandWords(part) {
  const w = words(part);
  while (w.length && (/^(sudo|doas|env|command|nohup|time)$/.test(w[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]))) w.shift();
  return w;
}

function rmOnRoot(w) {
  if (!w.length || w[0] !== 'rm') return null;
  const args = w.slice(1);
  if (args.includes('--no-preserve-root')) return 'rm with --no-preserve-root';
  const recursive = args.some((a) => /^-[A-Za-z]*[rR][A-Za-z]*$/.test(a) || a === '--recursive');
  if (!recursive) return null;
  let options = true;
  for (const a of args) {
    if (options && a === '--') { options = false; continue; }
    if (options && a.startsWith('-')) continue;
    if (ROOT_TARGET.test(a)) return 'rm -rf on the root or home folder';
  }
  return null;
}

function removeItemOnRoot(w) {
  if (!w.length || !/^(Remove-Item|ri|rd|rmdir|del|erase)$/i.test(w[0])) return null;
  const args = w.slice(1);
  const recursive = args.some((a) => /^-Recurse$/i.test(a) || /^\/s$/i.test(a) || /^-r$/i.test(a));
  if (!recursive) return null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^-(Path|LiteralPath)$/i.test(a)) continue;
    if (a.startsWith('-') || /^\/[a-z]$/i.test(a)) continue;
    if (ROOT_TARGET.test(a.replace(/,$/, ''))) return 'Remove-Item -Recurse on a drive root or home folder';
  }
  return null;
}

// Splits "git -C dir -c k=v push ..." into { dir, sub, args }.
function gitCommand(w) {
  if (!w.length || !/^git(\.exe)?$/i.test(w[0])) return null;
  let i = 1;
  let dir = null;
  while (i < w.length && w[i].startsWith('-')) {
    if (w[i] === '-C') { dir = w[i + 1]; i += 2; continue; }
    if (w[i] === '-c' || w[i] === '--git-dir' || w[i] === '--work-tree') { i += 2; continue; }
    i++;
  }
  return { dir, sub: w[i], args: w.slice(i + 1) };
}

function protectedRef(ref, branchOf) {
  let dest = ref.replace(/^\+/, '');
  if (dest.includes(':')) dest = dest.slice(dest.lastIndexOf(':') + 1);
  if (dest === 'HEAD' || dest === '@') dest = branchOf() || '';
  dest = dest.replace(/^refs\/heads\//, '');
  return PROTECTED_BRANCHES.includes(dest) ? dest : null;
}

function forcePushToProtected(git, branchOf) {
  if (!git || git.sub !== 'push') return null;
  const flags = git.args.filter((a) => a.startsWith('-'));
  const positional = git.args.filter((a) => !a.startsWith('-'));
  const forcedFlag = flags.some((a) => /^--force(-with-lease|-if-includes)?(=.*)?$/.test(a) || /^-[A-Za-z]*f[A-Za-z]*$/.test(a));
  const refspecs = positional.slice(1);
  if (refspecs.length === 0) {
    // "git push --force" with no branch pushes the current branch.
    if (!forcedFlag || flags.some((a) => a === '--all' || a === '--mirror' || a === '--tags')) {
      return forcedFlag && flags.includes('--mirror') ? 'force push (--mirror)' : null;
    }
    const b = branchOf();
    return b && PROTECTED_BRANCHES.includes(b) ? `force push to ${b}` : null;
  }
  for (const ref of refspecs) {
    const forced = forcedFlag || ref.startsWith('+');
    const b = forced && protectedRef(ref, branchOf);
    if (b) return `force push to ${b}`;
  }
  return null;
}

function hardResetOnProtected(git, branchOf) {
  if (!git || git.sub !== 'reset' || !git.args.includes('--hard')) return null;
  const b = branchOf();
  return b && PROTECTED_BRANCHES.includes(b) ? `git reset --hard on ${b}` : null;
}

function dropDatabase(part, w) {
  if (!/\bdrop\s+database\b/i.test(part)) return null;
  // Searching for or writing about the words is fine; running them is not.
  if (w.length && /^(git|grep|rg|findstr|Select-String|ag)$/i.test(w[0])) return null;
  return 'DROP DATABASE';
}

function currentBranch(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function decide(input, opts = {}) {
  if (!input || typeof input !== 'object') return { allow: true };
  if (input.tool_name !== 'Bash' && input.tool_name !== 'PowerShell') return { allow: true };
  const cmd = input.tool_input && typeof input.tool_input.command === 'string' ? input.tool_input.command : '';
  if (!cmd.trim()) return { allow: true };
  const baseDir = typeof input.cwd === 'string' && input.cwd ? input.cwd : process.cwd();
  const lookup = opts.branchOf || currentBranch;

  // Check each part of a chained command on its own.
  for (const part of cmd.split(/\s*(?:&&|\|\||;|\n)\s*/)) {
    const w = commandWords(part);
    const git = gitCommand(w);
    const dir = git && git.dir ? path.resolve(baseDir, git.dir) : baseDir;
    let cached;
    const branchOf = () => (cached === undefined ? (cached = lookup(dir)) : cached);
    const hit = rmOnRoot(w) || removeItemOnRoot(w) || forcePushToProtected(git, branchOf) || hardResetOnProtected(git, branchOf) || dropDatabase(part, w);
    if (hit) {
      return { allow: false, reason: `Blocked by block-dangerous-commands: ${hit}. If this is really needed, ask the user to run it themselves.` };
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

module.exports = { decide };

if (require.main === module) main().then((code) => { process.exitCode = code; });
