'use strict';
// Loads kit files and applies the optional private overlay (config/private/).

const fs = require('fs');
const path = require('path');

// Files in config/private/ that configure the overlay but are not kit files.
const OVERLAY_META = new Set(['kit.config.json', 'denylist.txt', 'README.md', '.gitkeep']);

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  (function rec(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const abs = path.join(d, entry.name);
      if (entry.isDirectory()) rec(abs);
      else if (entry.isFile()) out.push(path.relative(dir, abs).split(path.sep).join('/'));
    }
  })(dir);
  return out.sort();
}

function loadSources(kitDir, privateDir) {
  const files = new Map();
  for (const rel of walk(kitDir)) {
    files.set(rel, { content: fs.readFileSync(path.join(kitDir, rel), 'utf8'), from: 'kit' });
  }

  let config = {};
  const overlayFiles = [];
  if (privateDir && fs.existsSync(privateDir)) {
    const cfgPath = path.join(privateDir, 'kit.config.json');
    if (fs.existsSync(cfgPath)) {
      try {
        config = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      } catch (e) {
        throw new Error(`Cannot read ${cfgPath}: ${e.message}`);
      }
    }
    for (const rel of walk(privateDir)) {
      if (OVERLAY_META.has(rel)) continue;
      files.set(rel, { content: fs.readFileSync(path.join(privateDir, rel), 'utf8'), from: 'private' });
      overlayFiles.push(rel);
    }
  }
  const overlayUsed = overlayFiles.length > 0 || Object.keys(config).length > 0;
  return { files, config, overlayUsed, overlayFiles };
}

// Which installer part a kit file belongs to.
function partOf(rel) {
  if (rel === 'global/CLAUDE.md') return 'global';
  if (rel.startsWith('agents/')) return 'agents';
  if (rel.startsWith('skills/')) return 'skills';
  if (rel.startsWith('hooks/') || rel === 'settings.example.json') return 'hooks';
  if (rel.startsWith('stacks/')) return 'stack';
  return null;
}

module.exports = { loadSources, partOf, walk };
