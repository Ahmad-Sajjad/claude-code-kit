#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseArgs, UsageError, USAGE } = require('./options');
const { loadSources } = require('./sources');
const { buildPlan } = require('./plan');
const { applyPlan, readManifest, MANIFEST_NAME } = require('./apply');
const { buildUninstallPlan, applyUninstall } = require('./uninstall');

const REPO_ROOT = path.join(__dirname, '..');
const VERSION = require('../package.json').version;

const LABELS = { add: '+ add    ', update: '~ update ', replace: '~ replace', same: '= same   ', skip: '! skip   ' };

function nodeTooOld(version) {
  return parseInt(String(version).split('.')[0], 10) < 18;
}

const UNINSTALL_LABELS = { remove: '- remove ', update: '~ update ', keep: '! keep   ', gone: '. gone   ', ignored: '? ignored' };

function runUninstall({ opts, base, root, out, err }) {
  try {
    if (!fs.existsSync(path.join(base, MANIFEST_NAME))) {
      out(`Nothing to uninstall: no ${MANIFEST_NAME} in ${base}.`);
      return 0;
    }
    const manifest = readManifest(base);
    const items = buildUninstallPlan({ root, manifest });
    out('Claude Code Kit uninstall');
    out(`Scope: ${opts.scope}   Folder: ${root}`);
    if (opts.dryRun) out('Dry run: nothing will be removed.');
    out('');
    for (const i of items) out(`  ${UNINSTALL_LABELS[i.action]}  ${i.mrel}${i.note ? `  (${i.note})` : ''}`);
    const count = (a) => items.filter((i) => i.action === a).length;
    out('');
    const summary = `${count('remove')} removed, ${count('update')} cleaned, ${count('keep')} kept because you changed them`;
    if (opts.dryRun) {
      out(`Dry run summary: ${summary}.`);
      return 0;
    }
    const result = applyUninstall(items, { base, root });
    out(`Summary: ${summary}.`);
    if (result.backupDir) out(`Backups of the files that kept your own content: ${result.backupDir}`);
    return 0;
  } catch (e) {
    err(`Error: ${e.message}`);
    return 1;
  }
}

function main(argv, env = {}) {
  const out = env.stdout || ((s) => process.stdout.write(s + '\n'));
  const err = env.stderr || ((s) => process.stderr.write(s + '\n'));
  const cwd = env.cwd || process.cwd();
  const home = env.home || process.env.CLAUDE_KIT_HOME || os.homedir();
  const kitDir = env.kitDir || path.join(REPO_ROOT, 'kit');
  const privateDir = env.privateDir === undefined ? path.join(REPO_ROOT, 'config', 'private') : env.privateDir;

  if (nodeTooOld(env.nodeVersion || process.versions.node)) {
    err('Claude Code Kit needs Node.js 18 or newer. Get it from https://nodejs.org');
    return 1;
  }

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      err(`Error: ${e.message}\n\n${USAGE}`);
      return 1;
    }
    throw e;
  }
  if (opts.help) {
    out(USAGE);
    return 0;
  }
  let root;
  let base;
  if (opts.scope === 'global') {
    base = path.join(home, '.claude');
    root = base;
  } else {
    root = path.resolve(cwd, opts.target || '.');
    let st;
    try {
      st = fs.statSync(root);
    } catch {
      err(`Error: target folder "${root}" does not exist. Create it first or pick another --target.`);
      return 1;
    }
    if (!st.isDirectory()) {
      err(`Error: target "${root}" is a file, not a folder.`);
      return 1;
    }
    const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
    if (same(root, path.resolve(home))) {
      err('Error: the target is your home folder. A project install there would point every project at hooks that only exist in your home folder. Use --scope global to install for all projects, or pick a project folder.');
      return 1;
    }
    base = path.join(root, '.claude');
  }

  if (opts.uninstall) return runUninstall({ opts, base, root, out, err });

  try {
    const sources = loadSources(kitDir, privateDir);
    const manifest = readManifest(base);
    const plan = buildPlan({ sources, opts, base, root, manifest });

    out('Claude Code Kit installer');
    out(`Scope: ${opts.scope}   Folder: ${root}   Team name: ${plan.teamName}`);
    if (opts.nameNote) out(opts.nameNote);
    if (sources.overlayUsed) out('Private overlay: used (config/private)');
    if (opts.dryRun) out('Dry run: nothing will be written.');
    out('');

    for (const item of plan.items) {
      out(`  ${LABELS[item.action]}  ${item.mrel}${item.note ? `  (${item.note})` : ''}`);
    }

    const count = (a) => plan.items.filter((i) => i.action === a).length;
    const changes = count('add') + count('update') + count('replace');
    out('');
    if (plan.items.length === 0) {
      out('Nothing to install for the parts you picked.');
      return 0;
    }
    if (changes === 0 && count('skip') === 0) {
      out('Already up to date.');
    }
    if (opts.dryRun) {
      out(`Dry run summary: ${count('add')} to add, ${count('update') + count('replace')} to update, ${count('skip')} to skip, ${count('same')} unchanged.`);
      return 0;
    }
    const result = applyPlan(plan, { base, manifest, version: VERSION });
    out(`Summary: ${count('add')} added, ${count('update') + count('replace')} updated, ${count('skip')} skipped, ${count('same')} unchanged.`);
    if (result.backupDir) out(`Backups: ${result.backupDir}`);
    return 0;
  } catch (e) {
    err(`Error: ${e.message}`);
    return 1;
  }
}

module.exports = { main, nodeTooOld };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
