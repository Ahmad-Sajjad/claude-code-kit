'use strict';
// The kit's policy lives in a marked block inside CLAUDE.md, so the user's own text is kept.

const START_PREFIX = '<!-- CLAUDE-CODE-KIT:START';
const START = '<!-- CLAUDE-CODE-KIT:START (managed by claude-code-kit: rerun the installer to update, write your own notes outside this block) -->';
const END = '<!-- CLAUDE-CODE-KIT:END -->';

function count(text, needle) {
  return text.split(needle).length - 1;
}

// Finds the kit block. Throws when the markers are broken, so the user's text is never cut.
function findBlock(text) {
  const starts = count(text, START_PREFIX);
  const ends = count(text, END);
  if (starts === 0 && ends === 0) return null;
  const s = text.indexOf(START_PREFIX);
  const e = text.indexOf(END);
  if (starts !== 1 || ends !== 1 || e < s) {
    throw new Error('CLAUDE.md has a broken claude-code-kit block (a START or END marker is missing or repeated). Fix the markers by hand or remove them, then run again. Nothing was changed.');
  }
  return { start: s, end: e + END.length };
}

function renderBlock(body) {
  return `${START}\n${body.replace(/\s+$/, '')}\n${END}`;
}

// Returns the new file text with the block inserted or replaced.
function upsertBlock(existing, body) {
  const block = renderBlock(body);
  if (existing === null || existing.trim() === '') return block + '\n';
  const found = findBlock(existing);
  if (found) return existing.slice(0, found.start) + block + existing.slice(found.end);
  return existing.replace(/\s*$/, '') + '\n\n' + block + '\n';
}

// Returns the text without the block, or null if nothing else is left.
function removeBlock(existing) {
  const found = findBlock(existing);
  if (!found) return existing;
  const rest = (existing.slice(0, found.start).replace(/\s+$/, '') + '\n\n' + existing.slice(found.end).replace(/^\s+/, '')).trim();
  return rest === '' ? null : rest + '\n';
}

function blockBody(text) {
  const found = findBlock(text);
  if (!found) return null;
  const inner = text.slice(found.start, found.end);
  return inner.slice(inner.indexOf('\n') + 1, inner.lastIndexOf('\n'));
}

module.exports = { upsertBlock, removeBlock, blockBody, renderBlock, START, END };
