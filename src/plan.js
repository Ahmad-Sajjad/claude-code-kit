'use strict';
// Builds the install plan: for each kit file, what would happen at its destination.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { partOf } = require('./sources');
const { upsertBlock, blockBody } = require('./claude-md-block');
const { parseSettings, mergeKitHooks, stringify, sameJson } = require('./settings-merge');

// Line endings are ignored, so a checkout with Windows line endings still counts as unchanged.
function sha256(text) {
  return crypto.createHash('sha256').update(String(text).replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

function fill(content, vars) {
  let out = content;
  for (const [key, value] of Object.entries(vars)) out = out.split(`{{${key}}}`).join(value);
  return out;
}

// Refuses to work through symbolic links between root and file, so nothing outside the
// target folder can be written or deleted.
function assertNoLinks(file, root) {
  const rel = path.relative(root, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`${file} is outside ${root}. Nothing was changed.`);
  let cur = root;
  for (const piece of rel.split(path.sep)) {
    cur = path.join(cur, piece);
    let st;
    try {
      st = fs.lstatSync(cur);
    } catch (e) {
      if (e.code === 'ENOENT') return;
      throw e;
    }
    if (st.isSymbolicLink()) throw new Error(`${cur} is a symbolic link. The kit does not write through links. Remove the link or pick another target. Nothing was changed.`);
  }
}

function readOrNull(file) {
  try {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink()) throw new Error(`${file} is a symbolic link. The kit does not write through links. Nothing was changed.`);
    if (!st.isFile()) throw new Error(`${file} exists but is not a file.`);
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

// Where settings.json points the hook commands. Project installs use Claude Code's project
// variable so the repo works wherever it is cloned; global installs use the absolute path.
function hooksDirFor(opts, base) {
  if (opts.scope === 'project') return '${CLAUDE_PROJECT_DIR}/.claude/hooks';
  return toPosix(path.join(base, 'hooks'));
}

function teamNameFor(opts, sources) {
  if (opts.nameGiven) return opts.name;
  return (sources.config && sources.config.teamName) || opts.name;
}

function buildPlan({ sources, opts, base, root, manifest }) {
  const teamName = teamNameFor(opts, sources);
  const items = [];

  for (const [rel, src] of sources.files) {
    const part = partOf(rel);
    if (!part || !opts.only.includes(part)) continue;

    let dest;
    let kind = 'file';
    if (part === 'stack') {
      if (opts.scope !== 'project' || !opts.stack || rel !== `stacks/${opts.stack}/CLAUDE.md`) continue;
      dest = path.join(root, 'CLAUDE.md');
    } else if (rel === 'settings.example.json') {
      dest = path.join(base, 'settings.json');
      kind = 'settings';
    } else if (part === 'global') {
      dest = path.join(base, 'CLAUDE.md');
      kind = 'block';
    } else {
      dest = path.join(base, ...rel.split('/'));
    }

    const content = fill(src.content, { TEAM_NAME: teamName, HOOKS_DIR: hooksDirFor(opts, base) });
    assertNoLinks(dest, root);
    const existing = readOrNull(dest);
    const mrel = toPosix(path.relative(root, dest));
    let newText = content;
    let action;
    let note = null;

    if (kind === 'settings') {
      const current = parseSettings(existing, dest);
      let kitSettings;
      try {
        kitSettings = JSON.parse(content);
      } catch (e) {
        throw new Error(`Kit file ${rel} is not valid JSON: ${e.message}`);
      }
      const merged = mergeKitHooks(current, kitSettings);
      newText = stringify(merged);
      if (existing === null) action = 'add';
      else if (sameJson(current, merged)) { action = 'same'; newText = existing; }
      else { action = 'update'; note = 'kit hooks merged, your settings kept'; }
    } else if (kind === 'block') {
      newText = upsertBlock(existing, content);
      const body = existing === null ? null : blockBody(existing);
      const known = manifest.files[mrel] && manifest.files[mrel].sha256;
      if (existing === null) action = 'add';
      else if (existing === newText) action = 'same';
      else if (body === null || (known && sha256(body) === known)) action = 'update';
      else if (opts.force) { action = 'replace'; note = 'your edits to the kit block replaced, backup kept'; }
      else { action = 'skip'; newText = existing; note = 'you edited the kit block; use --force to replace it (a backup is kept)'; }
    } else if (existing === null) {
      action = 'add';
    } else if (existing === content) {
      action = 'same';
    } else if (manifest.files[mrel] && manifest.files[mrel].sha256 === sha256(existing)) {
      action = 'update';
      note = 'kit file changed, yours did not';
    } else if (opts.force) {
      action = 'replace';
      note = 'backup kept';
    } else {
      action = 'skip';
      note = 'you changed this file; use --force to replace it (a backup is kept)';
    }

    items.push({ rel, part, kind, from: src.from, dest, mrel, existing, newText, action, note });
  }

  items.sort((a, b) => a.mrel.localeCompare(b.mrel));
  return { items, teamName };
}

module.exports = { buildPlan, sha256, fill, readOrNull, toPosix, assertNoLinks };
