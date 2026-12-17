#!/usr/bin/env node
'use strict';
// Privacy scan: fails if the public repo contains private names, emails, keys or user paths.
// Config: .privacy.json (deny words, allowed lines) and the optional private config/private/denylist.txt.

const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage']);
const SKIP_REL = new Set(['config/private', '.privacy.json', 'package-lock.json', '.env']);
const ALLOWED_EMAIL_DOMAINS = ['example.com', 'example.org', 'anthropic.com'];

const BUILT_IN_RULES = [
  { name: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { name: 'anthropic-key', re: /sk-ant-[A-Za-z0-9_-]{8,}/g },
  { name: 'github-token', re: /gh[pousr]_[A-Za-z0-9]{20,}/g },
  { name: 'aws-key', re: /AKIA[0-9A-Z]{16}/g },
  { name: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'windows-user-path', re: /[A-Za-z]:\\{1,2}Users\\{1,2}[A-Za-z0-9._-]+/gi },
  { name: 'mac-user-path', re: /\/Users\/[A-Za-z0-9._-]+/g },
  { name: 'linux-home-path', re: /\/home\/[A-Za-z0-9._-]+/g },
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function loadConfig(root) {
  const cfg = { deny: [], allow: [] };
  const cfgPath = path.join(root, '.privacy.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    cfg.deny.push(...(parsed.deny || []));
    cfg.allow.push(...(parsed.allow || []));
  }
  const privateList = path.join(root, 'config', 'private', 'denylist.txt');
  if (fs.existsSync(privateList)) {
    for (const line of fs.readFileSync(privateList, 'utf8').split(/\r?\n/)) {
      const word = line.trim();
      if (word && !word.startsWith('#')) cfg.deny.push(word);
    }
  }
  return cfg;
}

function buildRules(cfg) {
  const rules = BUILT_IN_RULES.slice();
  const unique = [...new Map(cfg.deny.map((w) => [w.toLowerCase(), w])).values()];
  for (const word of unique) {
    rules.push({ name: 'denied-word', re: new RegExp('\\b' + escapeRe(word) + '\\b', 'gi') });
  }
  return rules;
}

function listFiles(root) {
  const out = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (SKIP_REL.has(rel)) continue;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(abs);
      } else if (entry.isFile()) {
        out.push(rel);
      }
    }
  })(root);
  return out.sort();
}

function isAllowed(cfg, rel, line, rule, match) {
  if (rule.name === 'email') {
    const domain = match.split('@')[1].toLowerCase();
    if (ALLOWED_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith('.' + d))) return true;
  }
  return cfg.allow.some((a) => a.file === rel && line.includes(a.contains));
}

function scan(root) {
  const cfg = loadConfig(root);
  const rules = buildRules(cfg);
  const findings = [];
  for (const rel of listFiles(root)) {
    const buf = fs.readFileSync(path.join(root, rel));
    if (buf.includes(0)) continue; // binary
    const lines = buf.toString('utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const rule of rules) {
        rule.re.lastIndex = 0;
        let m;
        while ((m = rule.re.exec(line)) !== null) {
          if (!isAllowed(cfg, rel, line, rule, m[0])) {
            findings.push({ file: rel, line: i + 1, rule: rule.name, match: m[0] });
          }
        }
      }
    });
  }
  return findings;
}

function main() {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const findings = scan(root);
  if (findings.length === 0) {
    console.log('Privacy scan passed: no private names, emails, keys or user paths found.');
    return 0;
  }
  console.error(`Privacy scan failed: ${findings.length} finding(s).`);
  for (const f of findings) console.error(`  ${f.file}:${f.line}  ${f.rule}  "${f.match}"`);
  return 1;
}

module.exports = { scan };

if (require.main === module) process.exitCode = main();
