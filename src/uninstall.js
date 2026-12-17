'use strict';
// Removes what the kit installed, using the manifest. Files the user changed are kept.

const fs = require('fs');
const path = require('path');
const { sha256, readOrNull, assertNoLinks } = require('./plan');
const { removeBlock, blockBody } = require('./claude-md-block');
const { parseSettings, stripKitHooks, stringify, sameJson } = require('./settings-merge');
const { MANIFEST_NAME } = require('./apply');

// Only paths the kit itself writes. A manifest entry outside this list is ignored, so a
// tampered manifest cannot point uninstall at other files.
const KIT_PATH = /^(?:\.claude\/)?(?:CLAUDE\.md|settings\.json|agents\/[\w.-]+\.md|hooks\/[\w.-]+\.js|skills\/[\w.-]+\/SKILL\.md)$/;
const KINDS = new Set(['file', 'block', 'settings']);

// Builds the uninstall plan: [{ mrel, dest, action: 'remove'|'update'|'keep'|'gone'|'ignored', newText, note }]
function buildUninstallPlan({ root, manifest }) {
  const items = [];
  for (const [mrel, entry] of Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b))) {
    if (!KIT_PATH.test(mrel) || !entry || !KINDS.has(entry.kind)) {
      items.push({ mrel, dest: null, action: 'ignored', note: 'not a kit path; left alone' });
      continue;
    }
    const dest = path.join(root, ...mrel.split('/'));
    assertNoLinks(dest, root);
    const existing = readOrNull(dest);
    if (existing === null) {
      items.push({ mrel, dest, action: 'gone' });
      continue;
    }
    if (entry.kind === 'settings') {
      const current = parseSettings(existing, dest);
      const stripped = stripKitHooks(current);
      if (sameJson(current, stripped)) items.push({ mrel, dest, action: 'gone', note: 'no kit hooks left in it' });
      else if (Object.keys(stripped).length === 0) items.push({ mrel, dest, action: 'remove', note: 'only kit hooks were in it' });
      else items.push({ mrel, dest, action: 'update', newText: stringify(stripped), note: 'kit hooks removed, your settings kept' });
    } else if (entry.kind === 'block') {
      const body = blockBody(existing);
      if (body === null) items.push({ mrel, dest, action: 'gone', note: 'kit block not found' });
      else if (sha256(body) !== entry.sha256) items.push({ mrel, dest, action: 'keep', note: 'you edited the kit block; remove it yourself' });
      else {
        const rest = removeBlock(existing);
        if (rest === null) items.push({ mrel, dest, action: 'remove' });
        else items.push({ mrel, dest, action: 'update', newText: rest, note: 'kit block removed, your text kept' });
      }
    } else if (sha256(existing) === entry.sha256) {
      items.push({ mrel, dest, action: 'remove' });
    } else {
      items.push({ mrel, dest, action: 'keep', note: 'you changed this file' });
    }
  }
  return items;
}

function removeEmptyDirs(dir, stopAt) {
  let d = dir;
  while (d.startsWith(stopAt) && d !== stopAt) {
    try {
      if (fs.readdirSync(d).length > 0) return;
      fs.rmdirSync(d);
    } catch {
      return;
    }
    d = path.dirname(d);
  }
}

// Files that keep the user's own content get a backup first. Files removed outright are
// exact copies of what the kit installed, so they need none.
function applyUninstall(items, { base, root, now = new Date() }) {
  const backupDir = path.join(base, 'backups', `claude-code-kit-uninstall-${now.toISOString().replace(/[:.]/g, '-')}`);
  let backups = 0;
  for (const item of items) {
    if (item.action === 'remove') {
      fs.unlinkSync(item.dest);
      removeEmptyDirs(path.dirname(item.dest), root);
    } else if (item.action === 'update') {
      const backupFile = path.join(backupDir, ...item.mrel.split('/'));
      fs.mkdirSync(path.dirname(backupFile), { recursive: true });
      fs.copyFileSync(item.dest, backupFile);
      backups++;
      fs.writeFileSync(item.dest, item.newText, 'utf8');
    }
  }
  const manifestFile = path.join(base, MANIFEST_NAME);
  if (fs.existsSync(manifestFile)) fs.unlinkSync(manifestFile);
  removeEmptyDirs(base, root === base ? path.dirname(base) : root);
  return { backups, backupDir: backups ? backupDir : null };
}

module.exports = { buildUninstallPlan, applyUninstall };
