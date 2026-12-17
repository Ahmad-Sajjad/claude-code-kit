'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { main } = require('../src/cli');

const KIT_DIR = path.join(__dirname, '..', 'kit');

function tmpDir(prefix = 'cck-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// Runs the installer in-process. privateDir defaults to none, so tests never use the real private overlay.
function run(args, env = {}) {
  const out = [];
  const err = [];
  const code = main(args, {
    stdout: (s) => out.push(s),
    stderr: (s) => err.push(s),
    kitDir: KIT_DIR,
    privateDir: null,
    ...env,
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

// Snapshot of every file under dir: relative path -> content.
function snapshot(dir) {
  const map = {};
  (function rec(d) {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const abs = path.join(d, e.name);
      if (e.isDirectory()) rec(abs);
      else map[path.relative(dir, abs).split(path.sep).join('/')] = fs.readFileSync(abs, 'utf8');
    }
  })(dir);
  return map;
}

const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

module.exports = { run, tmpDir, snapshot, read, write, KIT_DIR };
