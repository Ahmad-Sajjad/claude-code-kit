import { test } from 'node:test';
import assert from 'node:assert';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listNotes, searchNotes, parseQuery, formatHits, formatList, NotesError } from './notes.js';

const SAMPLE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'notes');

test('UAC-7: list_notes lists every sample note with its title', async () => {
  const notes = await listNotes(SAMPLE);
  assert.ok(notes.length >= 5);
  const deploy = notes.find((n) => n.file === 'deploy.md');
  assert.strictEqual(deploy?.title, 'Deploying Acme Shop');
  assert.ok(notes.some((n) => n.file.startsWith('decisions/')), 'subfolders are included');
  assert.match(formatList(notes), /^\d+ note\(s\):\n- /);
});

test('UAC-7: search_notes returns matching notes with file names and lines', async () => {
  const hits = await searchNotes(SAMPLE, 'rollback');
  assert.ok(hits.length >= 1);
  assert.strictEqual(hits[0].file, 'deploy.md');
  assert.ok(hits[0].snippets.some((s) => /rollback/i.test(s)));
  const text = formatHits('rollback', hits);
  assert.match(text, /## Deploying Acme Shop \(deploy\.md\)/);
});

test('search needs every word, is case-insensitive, and respects the limit', async () => {
  const both = await searchNotes(SAMPLE, 'SESSION cookie');
  assert.ok(both.length >= 1);
  for (const h of both) assert.ok(h.snippets.length > 0);
  assert.deepStrictEqual(await searchNotes(SAMPLE, 'rollback kubernetes-not-here'), []);
  const one = await searchNotes(SAMPLE, 'the', 1);
  assert.strictEqual(one.length, 1);
});

test('no match gives a clear message', async () => {
  const hits = await searchNotes(SAMPLE, 'zebra');
  assert.deepStrictEqual(hits, []);
  assert.strictEqual(formatHits('zebra', hits), 'No notes match "zebra".');
});

test('empty or punctuation-only query is refused', () => {
  assert.throws(() => parseQuery('   '), NotesError);
  assert.throws(() => parseQuery('?!'), /Search query is empty/);
  assert.deepStrictEqual(parseQuery('Deploy, deploy! rollback?'), ['deploy', 'rollback']);
});

test('missing notes folder and empty folder give clear results', async () => {
  await assert.rejects(searchNotes(path.join(SAMPLE, 'nope'), 'x'), /Notes folder not found/);
  const empty = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-'));
  assert.deepStrictEqual(await listNotes(empty), []);
  assert.match(formatList([]), /No notes found/);
});

test('only .md files are read and hidden folders are skipped', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-'));
  await fs.writeFile(path.join(dir, 'a.md'), '# A\nhello');
  await fs.writeFile(path.join(dir, 'secret.env'), 'hello');
  await fs.mkdir(path.join(dir, '.git'));
  await fs.writeFile(path.join(dir, '.git', 'b.md'), 'hello');
  const hits = await searchNotes(dir, 'hello');
  assert.deepStrictEqual(hits.map((h) => h.file), ['a.md']);
});
