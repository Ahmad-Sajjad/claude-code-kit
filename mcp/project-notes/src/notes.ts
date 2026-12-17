// Note logic for the project-notes MCP server: list and search Markdown files in one folder.
// Kept free of MCP code so it is easy to test.

import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface NoteInfo {
  file: string; // path relative to the notes folder, with forward slashes
  title: string;
}

export interface SearchHit extends NoteInfo {
  score: number;
  snippets: string[];
}

export class NotesError extends Error {}

const MAX_FILES = 2000;
const MAX_FILE_BYTES = 1_000_000;
const SNIPPET_LENGTH = 160;

async function walk(dir: string, root: string, out: string[]): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (e) {
    if (dir === root) throw e;
    return; // an unreadable subfolder is skipped, the rest still works
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;
    if (entry.name.startsWith('.')) continue;
    const abs = path.join(dir, entry.name);
    // Symlinks are skipped so the server never reads outside the notes folder.
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) await walk(abs, root, out);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) out.push(abs);
  }
}

async function noteFiles(notesDir: string): Promise<string[]> {
  let stat;
  try {
    stat = await fs.stat(notesDir);
  } catch {
    throw new NotesError(`Notes folder not found: ${notesDir}. Set NOTES_DIR to a folder of .md files.`);
  }
  if (!stat.isDirectory()) throw new NotesError(`NOTES_DIR is not a folder: ${notesDir}`);
  const files: string[] = [];
  await walk(notesDir, notesDir, files);
  return files.sort();
}

function titleOf(text: string, file: string): string {
  const heading = text.split(/\r?\n/).find((l) => /^#\s+\S/.test(l));
  return heading ? heading.replace(/^#\s+/, '').trim() : path.basename(file, path.extname(file));
}

// Notes over 1 MB and unreadable files are skipped (treated as empty).
async function readNote(abs: string): Promise<string> {
  try {
    const stat = await fs.stat(abs);
    if (stat.size > MAX_FILE_BYTES) return '';
    return await fs.readFile(abs, 'utf8');
  } catch {
    return '';
  }
}

function rel(notesDir: string, abs: string): string {
  return path.relative(notesDir, abs).split(path.sep).join('/');
}

export async function listNotes(notesDir: string): Promise<NoteInfo[]> {
  const files = await noteFiles(notesDir);
  const notes: NoteInfo[] = [];
  for (const abs of files) {
    notes.push({ file: rel(notesDir, abs), title: titleOf(await readNote(abs), abs) });
  }
  return notes;
}

export function parseQuery(query: string): string[] {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length > 0);
  if (terms.length === 0) throw new NotesError('Search query is empty. Give one or more words to look for.');
  return [...new Set(terms)];
}

function countOf(haystack: string, needle: string): number {
  let count = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    count++;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return count;
}

function trimSnippet(line: string): string {
  const clean = line.trim().replace(/\s+/g, ' ');
  return clean.length > SNIPPET_LENGTH ? clean.slice(0, SNIPPET_LENGTH - 1) + '…' : clean;
}

// Scores each note by how often the query words appear (title matches count three times).
// A note must contain every word to match.
export async function searchNotes(notesDir: string, query: string, limit = 5): Promise<SearchHit[]> {
  const terms = parseQuery(query);
  const files = await noteFiles(notesDir);
  const hits: SearchHit[] = [];
  for (const abs of files) {
    const text = await readNote(abs);
    const lower = text.toLowerCase();
    if (!terms.every((t) => lower.includes(t))) continue;
    const title = titleOf(text, abs);
    const lowerTitle = title.toLowerCase();
    let score = 0;
    for (const t of terms) score += countOf(lower, t) + 2 * countOf(lowerTitle, t);
    const snippets = text
      .split(/\r?\n/)
      .filter((l) => !/^#/.test(l) && terms.some((t) => l.toLowerCase().includes(t)))
      .slice(0, 3)
      .map(trimSnippet);
    hits.push({ file: rel(notesDir, abs), title, score, snippets });
  }
  hits.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
  return hits.slice(0, limit);
}

export function formatList(notes: NoteInfo[]): string {
  if (notes.length === 0) return 'No notes found. Add .md files to the notes folder.';
  return `${notes.length} note(s):\n` + notes.map((n) => `- ${n.file}: ${n.title}`).join('\n');
}

export function formatHits(query: string, hits: SearchHit[]): string {
  if (hits.length === 0) return `No notes match "${query}".`;
  return hits
    .map((h) => [`## ${h.title} (${h.file})`, ...h.snippets.map((s) => `> ${s}`)].join('\n'))
    .join('\n\n');
}
