# project-notes: example MCP server

A small [MCP](https://modelcontextprotocol.io) server for Claude Code, written in TypeScript. It lets Claude list and search a folder of Markdown notes, such as runbooks, decisions and conventions. Use it as a starting point for your own server.

- Tools: `list_notes` and `search_notes`
- Transport: stdio
- No network, no AI calls, reads only `.md` files inside the notes folder (no symlinks, no hidden folders)
- Sample notes in `notes/` are made up (a fictional "Acme Shop")

## Build

```
cd mcp/project-notes
npm install
npm run build
npm test
```

## Add it to Claude Code

From your project folder, using the full path to `dist/index.js`:

```
claude mcp add project-notes -- node /full/path/to/claude-code-kit/mcp/project-notes/dist/index.js
```

To search your own notes instead of the samples, set `NOTES_DIR`:

```
claude mcp add project-notes -e NOTES_DIR=/full/path/to/your/notes -- node /full/path/to/claude-code-kit/mcp/project-notes/dist/index.js
```

On Windows, use forward slashes or quotes, for example `node "C:/tools/claude-code-kit/mcp/project-notes/dist/index.js"`.

Add `--scope project` to share it with your team through `.mcp.json`. Claude Code asks each person to approve a project server the first time they run `claude` there.

Check it with `claude mcp list` (it should say Connected), then ask Claude: "Search the project notes for rollback".

## Tools

| Tool | Input | Returns |
| --- | --- | --- |
| `list_notes` | none | Every note with its file name and title |
| `search_notes` | `query` (1 to 200 characters), `limit` (1 to 20, default 5) | Notes that contain every word, best first, with up to 3 matching lines each |

Errors (missing folder, empty query) come back as a clear tool error, not a crash.

## Make it your own

- Tool logic is in `src/notes.ts`, with tests in `src/notes.test.ts`.
- Tools are registered in `src/index.ts` with `server.registerTool(name, { description, inputSchema }, handler)`.
- `src/server.test.ts` starts the real server over stdio with the MCP client, the same way Claude Code does.
