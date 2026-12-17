# Claude Code Kit

A drop-in Claude Code setup taken from a real, daily-used configuration: a lead-engineer working policy, a team of 6 subagents on the right models, a parallel-build skill, two safety hooks, CLAUDE.md templates for common stacks, and an example MCP server. Install it into a project or into your home folder in one command, and remove it just as cleanly.

![Install demo](docs/demo.gif)

## What you get

| Part | What it does |
| --- | --- |
| Working policy (`CLAUDE.md`) | Tells the main session how to plan, delegate, test, review and report. Installed as a marked block, so your own CLAUDE.md text stays. |
| 6 agents | `chief-architect` (Fable, plans only), `backend-developer` (Opus), `frontend-developer` (Sonnet), `qa-engineer` (Sonnet, told to change test files only), `code-reviewer` (Opus, read-only), `quick-assistant` (Haiku, docs and lookups). |
| `/parallel-feature` skill | Plan, approve, then build backend, frontend and tests in parallel with a fixed API contract. |
| `protect-secrets` hook | Blocks the usual ways Claude reads or edits `.env`, `*.pem`, `*.key`, `credentials*.json` and SSH keys: file tools, search globs and shell commands that name them. `.env.example` is fine. |
| `block-dangerous-commands` hook | Blocks `rm -rf /` or `~`, force pushes to `main`/`master` (also a bare `git push --force` while on `main`), `git reset --hard` on `main`, `DROP DATABASE`, and recursive deletes of a drive root. |
| Stack templates | Project `CLAUDE.md` for Next.js, NestJS or Python: commands, folder layout, coding and testing rules. |
| Example MCP server | `mcp/project-notes`, a TypeScript server that lists and searches Markdown notes. See its [README](mcp/project-notes/README.md). |

No API keys, no network calls, no cost. The installer has no dependencies beyond Node.js.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer and [Claude Code](https://code.claude.com).

```
git clone https://github.com/Ahmad-Sajjad/claude-code-kit.git
cd claude-code-kit
```

Install into a project (macOS / Linux):

```
./install.sh --target ~/code/my-app --name "Acme" --stack nextjs
```

Windows (PowerShell):

```
.\install.ps1 --target C:\code\my-app --name "Acme" --stack nextjs
```

If PowerShell blocks the script, run `powershell -ExecutionPolicy Bypass -File .\install.ps1 ...` instead.

Then open Claude Code in that project and run `/agents` to see the team. Try `/parallel-feature add a wishlist page` for a full build.

To install for all your projects instead, use `--scope global` (writes to `~/.claude`).

## Options

| Option | Meaning |
| --- | --- |
| `--scope project` or `global` | `project` (default) installs into `<target>/.claude`. `global` installs into `~/.claude`. |
| `--target <path>` | Project folder. Default: the current folder. |
| `--stack nextjs`, `nestjs` or `python` | Also writes that stack's `CLAUDE.md` to the project root. |
| `--name "<team>"` | Your team or company name, used in the agents. Default: "your company". |
| `--only <parts>` | Install only some parts: `global`, `agents`, `skills`, `hooks`, `stack`. |
| `--dry-run` | Show what would change and write nothing. |
| `--force` | Replace files you changed. A backup is kept. |
| `--uninstall` | Remove what the kit installed and you did not change. |

## Safe by default

- Files you changed, and edits inside the kit block of `CLAUDE.md`, are never overwritten without `--force`. Before the installer changes an existing file, a backup goes to `.claude/backups/claude-code-kit-<time>/`.
- An existing `settings.json` is merged, not replaced. Your keys and hooks stay. Installing twice does not add the hooks twice.
- If `settings.json` is not valid JSON, or the kit markers in `CLAUDE.md` are broken, the installer stops before writing anything.
- The installer never writes through symbolic links, and refuses a project install into your home folder.
- Running the installer again only updates what changed. `.claude/.kit-manifest.json` records what it installed, so `--uninstall` removes exactly that and nothing outside the kit's own paths. Files it cleans (your `settings.json`, your `CLAUDE.md`) are backed up first.

## What the hooks can and cannot do

The hooks are a guardrail against common mistakes, not a sandbox. They read the command Claude is about to run, so a command that reaches a secret without naming it, such as `grep -r API_KEY .`, is not caught, and a determined script can get around any text check. For a second layer, add Claude Code's own deny rules to your `settings.json`:

```json
{
  "permissions": {
    "deny": ["Read(./.env)", "Read(./.env.*)", "Read(./**/*.pem)", "Read(./**/*.key)"]
  }
}
```

Keep real secrets out of the project folder where you can, and review what Claude runs in auto-accept modes.

## Make it yours

- Change a model: edit `model:` in the agent's front matter (`kit/agents/*.md`). If your plan has no access to Fable, set `chief-architect` to `opus`.
- Private overlay: files in `config/private/` (gitignored) with the same path as a kit file replace it, and new files are added. `config/private/kit.config.json` can set `{"teamName": "..."}`. Use it for company-only prompts that should never be public.
- Privacy scan: `npm run check:private` fails if the repo contains names from `.privacy.json` or `config/private/denylist.txt`, emails, API key patterns or personal folder paths.

## Develop

```
npm test                 # installer, hooks and privacy scan tests (59)
npm run check:private    # privacy scan
cd mcp/project-notes && npm install && npm test   # 9 tests
```

GitHub Actions runs everything on Linux, macOS and Windows with Node 18 and 22. `python tools/make-demo-gif.py` redraws the demo GIF from a real run.

## License

MIT. See [LICENSE](LICENSE).
