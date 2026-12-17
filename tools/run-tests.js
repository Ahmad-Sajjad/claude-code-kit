#!/usr/bin/env node
'use strict';
// Runs test/*.test.js with node --test. Listing files ourselves works the same on Node 18 to 26
// (directory and glob arguments differ between versions, and default discovery would also pick up
// the MCP example's TypeScript tests).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = path.join(__dirname, '..', 'test');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js')).sort().map((f) => path.join(dir, f));
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exitCode = r.status === null ? 1 : r.status;
