// End-to-end test: starts the real server over stdio with the MCP client, like Claude Code does.
import { test } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));

async function connect(env: Record<string, string> = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(here, 'index.js')],
    env: { ...(process.env as Record<string, string>), ...env },
  });
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await client.connect(transport);
  return client;
}

function text(result: unknown): string {
  const content = (result as { content: { type: string; text: string }[] }).content;
  return content.map((c) => c.text).join('\n');
}

test('UAC-7: the server lists its two tools and answers search_notes over stdio', async () => {
  const client = await connect();
  try {
    const tools = await client.listTools();
    assert.deepStrictEqual(tools.tools.map((t) => t.name).sort(), ['list_notes', 'search_notes']);

    const list = await client.callTool({ name: 'list_notes', arguments: {} });
    assert.match(text(list), /deploy\.md: Deploying Acme Shop/);

    const search = await client.callTool({ name: 'search_notes', arguments: { query: 'rollback' } });
    assert.ok(!search.isError);
    assert.match(text(search), /\(deploy\.md\)/);

    const bad = await client.callTool({ name: 'search_notes', arguments: { query: '?!' } });
    assert.strictEqual(bad.isError, true);
    assert.match(text(bad), /Search query is empty/);
  } finally {
    await client.close();
  }
});

test('a wrong NOTES_DIR gives a clear tool error, not a crash', async () => {
  const client = await connect({ NOTES_DIR: path.join(here, 'no-such-folder') });
  try {
    const r = await client.callTool({ name: 'list_notes', arguments: {} });
    assert.strictEqual(r.isError, true);
    assert.match(text(r), /Notes folder not found/);
  } finally {
    await client.close();
  }
});
