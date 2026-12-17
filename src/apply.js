'use strict';
// Writes the plan to disk: backups first, then files, then the manifest.

const fs = require('fs');
const path = require('path');
const { sha256 } = require('./plan');
const { blockBody } = require('./claude-md-block');

const MANIFEST_NAME = '.kit-manifest.json';
const WRITE_ACTIONS = new Set(['add', 'update', 'replace']);

function manifestPath(base) {
  return path.join(base, MANIFEST_NAME);
}

function readManifest(base) {
  const file = manifestPath(base);
  if (!fs.existsSync(file)) return { kit: 'claude-code-kit', files: {} };
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!m.files || typeof m.files !== 'object') m.files = {};
    return m;
  } catch (e) {
    throw new Error(`Cannot read ${file}: ${e.message}. Fix or delete it, then run again.`);
  }
}

function timestamp(now) {
  return now.toISOString().replace(/[:.]/g, '-');
}

function applyPlan(plan, { base, manifest, version, now = new Date() }) {
  const changed = plan.items.filter((i) => WRITE_ACTIONS.has(i.action));
  const backupDir = path.join(base, 'backups', `claude-code-kit-${timestamp(now)}`);
  let backups = 0;

  for (const item of changed) {
    if (item.existing !== null) {
      const backupFile = path.join(backupDir, ...item.mrel.split('/'));
      fs.mkdirSync(path.dirname(backupFile), { recursive: true });
      fs.writeFileSync(backupFile, item.existing, 'utf8');
      backups++;
    }
    fs.mkdirSync(path.dirname(item.dest), { recursive: true });
    fs.writeFileSync(item.dest, item.newText, 'utf8');
  }

  const manifestExists = fs.existsSync(manifestPath(base));
  for (const item of plan.items) {
    if (item.action === 'skip') continue;
    const hash = item.kind === 'block' ? sha256(blockBody(item.newText) || '') : sha256(item.newText);
    manifest.files[item.mrel] = { sha256: hash, kind: item.kind };
  }
  if (changed.length > 0 || !manifestExists) {
    manifest.kit = 'claude-code-kit';
    manifest.version = version;
    manifest.updatedAt = now.toISOString();
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(manifestPath(base), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }
  return { written: changed.length, backups, backupDir: backups ? backupDir : null };
}

module.exports = { applyPlan, readManifest, MANIFEST_NAME };
