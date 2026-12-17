#!/usr/bin/env node
// project-notes: a small example MCP server for Claude Code.
// Tools: list_notes and search_notes over the Markdown files in NOTES_DIR (default: the sample notes/ folder).
// Runs over stdio. No network, no AI calls.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { listNotes, searchNotes, formatList, formatHits, NotesError } from './notes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const notesDir = path.resolve(process.env.NOTES_DIR || path.join(here, '..', 'notes'));

const server = new McpServer({ name: 'project-notes', version: '0.1.0' });

function errorResult(e: unknown) {
  const message = e instanceof NotesError ? e.message : `Unexpected error: ${(e as Error).message}`;
  return { content: [{ type: 'text' as const, text: message }], isError: true };
}

server.registerTool(
  'list_notes',
  {
    title: 'List project notes',
    description: 'List every Markdown note in the project notes folder, with its title.',
    inputSchema: {},
  },
  async () => {
    try {
      return { content: [{ type: 'text', text: formatList(await listNotes(notesDir)) }] };
    } catch (e) {
      return errorResult(e);
    }
  },
);

server.registerTool(
  'search_notes',
  {
    title: 'Search project notes',
    description:
      'Search the project notes for one or more words. Returns the best matching notes with file names and matching lines.',
    inputSchema: {
      query: z.string().min(1).max(200).describe('Words to look for, for example "deploy rollback"'),
      limit: z.number().int().min(1).max(20).optional().describe('Most notes to return (default 5)'),
    },
  },
  async ({ query, limit }) => {
    try {
      return { content: [{ type: 'text', text: formatHits(query, await searchNotes(notesDir, query, limit ?? 5)) }] };
    } catch (e) {
      return errorResult(e);
    }
  },
);

await server.connect(new StdioServerTransport());
