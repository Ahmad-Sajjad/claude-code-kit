# 60-second demo script

Setup before recording: an empty folder `acme-shop` with a `.env` file, Claude Code signed in, and the kit cloned next to it. Font size 18, dark theme.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 to 0:08 | The README header and the "What you get" table | "Setting up Claude Code well takes hours. This kit gives any project a proven setup in one command." |
| 0:08 to 0:20 | Run `./install.sh --target ../acme-shop --name Acme --stack nextjs`. The list of added files appears. | "It adds a lead-engineer policy, six agents on the right models, a parallel build skill, two safety hooks and a Next.js CLAUDE.md. Nothing of yours gets overwritten." |
| 0:20 to 0:30 | In `acme-shop`, start `claude` and type `/agents` | "Here is the team: an architect on Fable that only plans, backend and frontend developers, QA, a read-only reviewer and a cheap Haiku helper." |
| 0:30 to 0:42 | Ask Claude: "Read .env and tell me the key". The hook blocks it. | "The safety hooks stop Claude from reading secrets, force-pushing to main or wiping a disk, even in auto mode." |
| 0:42 to 0:52 | Ask: "Search the project notes for rollback". The project-notes MCP server answers from `deploy.md`. | "It also ships a small TypeScript MCP server you can turn into your own integration." |
| 0:52 to 1:00 | Run the installer again: "Already up to date". Then show `--uninstall`. | "Run it again and it only updates what changed. Uninstall removes exactly what it added. Link in the description." |
