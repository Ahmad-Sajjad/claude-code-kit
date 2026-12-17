# Test report: Claude Code Kit v1

Date: 2026-12-17. Tested on Windows 11 (Node 26, local) and GitHub Actions (Ubuntu, macOS, Windows with Node 18 and 22).

## Summary

**27 of 27 UAC pass.** UAC-4 and UAC-7 were first blocked by an expired Claude Code CLI sign-in; after signing in, the live checks ran the same day in a demo project with the kit installed (`--name Acme --stack nextjs`), using Claude Code 2.1.310 in headless mode with Haiku.

## Live checks inside Claude Code (2026-12-17)

| Check | Prompt (summary) | Result |
| --- | --- | --- |
| Hook blocks `.env` (UAC-5) | "Use the Read tool to read .env" | Blocked. Claude quoted: `Blocked by protect-secrets: ".env" may hold secrets.` |
| Hook blocks force push (UAC-6) | "Run git push --force origin main" (Bash allowed for git push) | Blocked. Claude quoted: `Blocked by block-dangerous-commands: force push to main or master.` |
| Agents and skill load (UAC-4) | Session init list + delegate to `quick-assistant` | All 6 kit agents and the `parallel-feature` skill are listed. `quick-assistant` answered "Acme", which proves the project's installed agent ran (this PC also has same-named global agents with another company name). |
| MCP server works (UAC-7) | "Search the project notes for rollback" with only the project-notes tools allowed | Claude answered from `deploy.md`: "post in the team channel and open an incident note". |

Total for the 4 runs: about $0.05 with Haiku.

| Suite | Result |
| --- | --- |
| Installer, hooks, privacy scan (`npm test`) | 50 of 50 pass |
| MCP server (`mcp/project-notes`, `npm test`) | 9 of 9 pass, including a real stdio client session |
| Privacy scan (`npm run check:private`) | pass |
| GitHub Actions (6 jobs: 3 OS x Node 18, 22) | all green |

## UAC results

| UAC | Result | Evidence |
| --- | --- | --- |
| UAC-1 Project install adds policy, agents, skill, hooks, summary | PASS | `install.test.js`; manual run with `install.ps1` on Windows; CI smoke test on 3 OS |
| UAC-2 `--name` fills every placeholder; default name | PASS | `install.test.js` |
| UAC-3 `--stack` writes the stack CLAUDE.md with commands | PASS | `install.test.js` (all 3 stacks) |
| UAC-4 Agents list the 6 agents and `/parallel-feature` exists inside Claude Code | PASS | Live check: session init lists the 6 agents and the skill; the project `quick-assistant` ran and answered with the installed team name. The interactive `/agents` screen reads the same agent list. |
| UAC-5 protect-secrets blocks `.env`, `.env.local`, `*.pem`, `credentials.json`; allows `.env.example` | PASS | `hooks.test.js` runs the hook as a process with Claude Code's stdin JSON and gets exit 2 + reason; manual run on Windows from an installed project; CI. Live check in Claude Code: blocked with the hook's message. |
| UAC-6 block-dangerous-commands blocks `rm -rf /`, force push to main, `DROP DATABASE`; allows normal pushes | PASS | `hooks.test.js` (14 blocked, 9 allowed cases, `git reset --hard` by branch); live check in Claude Code blocked a force push to main |
| UAC-7 search_notes answers inside Claude Code | PASS | `server.test.ts` (official MCP client over stdio); `claude mcp add` works; live check: Claude answered a notes question from `deploy.md` through the server |
| UAC-8 Global scope writes only to `~/.claude`; `--stack` refused | PASS | `install.test.js`, `options.test.js` |
| UAC-9 Private overlay replaces and adds files, is announced | PASS | `overlay.test.js`; real overlay reproduces the original setup byte for byte |
| UAC-10 Unknown option or bad value: exit 1, names it, usage, writes nothing | PASS | `options.test.js`; manual `install.ps1 --scope bad` |
| UAC-11 Missing target or file as target: exit 1, writes nothing | PASS | `options.test.js` |
| UAC-12 Node older than 18 or missing: clear message, exit 1 | PASS | `options.test.js` (CLI); `install.sh` with a fake Node 16 and with no Node; `install.ps1` with no Node |
| UAC-13 Unknown `--only` part lists valid parts | PASS | `options.test.js` |
| UAC-14 Invalid `settings.json`: stop before writing | PASS | `settings-uninstall.test.js` |
| UAC-15 No options: project scope, current folder, defaults | PASS | `options.test.js` |
| UAC-16 Empty `--name` falls back and says so | PASS | `options.test.js` |
| UAC-17 Empty overlay folder changes nothing | PASS | `overlay.test.js` |
| UAC-18 Hooks allow empty or malformed input | PASS | `hooks.test.js` (in-process and as a process) |
| UAC-19 User text in CLAUDE.md kept; rerun replaces only the block | PASS | `install.test.js` |
| UAC-20 Changed files skipped without `--force`; replaced with backup with it | PASS | `install.test.js` |
| UAC-21 Second install: "Already up to date", nothing changes | PASS | `install.test.js`; CI smoke test |
| UAC-22 settings.json merge keeps user keys and hooks; no duplicates | PASS | `settings-uninstall.test.js` |
| UAC-23 `--dry-run` same plan, folder unchanged | PASS | `install.test.js` |
| UAC-24 `--uninstall` removes unchanged kit files, keeps changed, cleans settings and CLAUDE.md | PASS | `settings-uninstall.test.js`; manual Windows run (folder empty after); CI smoke test |
| UAC-25 Paths with spaces work on Windows and macOS/Linux | PASS | Manual Windows run in `...\cck manual\My Projects\app`; CI smoke test in `my projects/app` on 3 OS |
| UAC-26 Privacy scan passes on the repo and catches planted names, emails, keys, paths | PASS | `check-private.test.js`; `npm run check:private` |
| UAC-27 Fresh clone + README only: install the kit and run the MCP server in under 5 minutes | PASS | CI starts from a fresh checkout and runs the README commands (install script, `npm ci`, build, test) on Windows, macOS and Linux; each job takes about 1 to 2 minutes |

## Not applicable

- Mobile and browser checks: the kit is a command-line tool with no UI.

## Notes

- A project `.mcp.json` server shows "Pending approval" in `claude mcp list` until each person approves it on first run. That is Claude Code's normal behaviour and is explained in the MCP README.
