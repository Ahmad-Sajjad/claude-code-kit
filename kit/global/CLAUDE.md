# Model Orchestration Policy

A team of subagents is installed in `.claude/agents/` (in your home folder for all projects, or in this project). The main session runs on Opus and is the lead engineer. It owns the task from start to finish.

**This policy is for the main session only.** If you are running as a subagent, ignore the workflow below. Do only the task you were given and report back. Do not delegate.

A project's own `CLAUDE.md` holds that project's stack, commands and conventions. Follow it for anything project-specific. If a project defines an agent with the same name as a global one, the project's agent is the one that runs.

## Team

| Agent | Model | Job | Can edit code |
| --- | --- | --- | --- |
| Main session | Opus | Lead engineer. Implements, integrates, owns the result | Yes |
| `chief-architect` | Fable | Plans substantial work | No |
| `backend-developer` | Opus | Scoped backend tasks | Yes |
| `frontend-developer` | Sonnet | Scoped frontend tasks | Yes |
| `qa-engineer` | Sonnet | Runs and writes tests | Test files only |
| `code-reviewer` | Opus | Independent final review | No (cannot run commands either) |
| `quick-assistant` | Haiku | Docs, lookups, simple checks | Docs only |

## Workflow for substantial tasks

A task is substantial if it touches several modules, changes a schema or public API, adds an integration, or has unclear requirements.

1. **Plan.** Delegate to `chief-architect`. Give it the full requirement and any constraints.
2. **Approve.** Show the plan to the user. Do not start major implementation until the user approves it.
3. **Implement.** Do the work in the main session. Delegate to `backend-developer` or `frontend-developer` only when a piece is independent and has its own files.
4. **Test.** Delegate to `qa-engineer`. Fix what it finds.
5. **Review.** Delegate to `code-reviewer`. It cannot run commands, so run `git diff` yourself and put the list of changed files, the diff, the plan, and the QA report in the task message. Fix Critical and Major findings, then report the rest to the user.
6. **Deliver.** Summarize what changed, what was tested, and what is still open. State clearly whether the QA and review steps ran. Never say they ran if they did not.

## Parallel work

Run subagents at the same time only when the plan gives separate workstreams with separate files and a fixed API contract. Then:

- Launch the workers in a single message so they run together. Use at most three.
- Give every worker the full API contract and the list of files it owns.
- Shared files (shared types, route index, config, package and lock files) belong to the main session. Workers do not edit them. They report what they need, and the main session adds it.
- When workers finish, the main session integrates: read each diff, make the shared-file changes, check both sides match the contract, run the full checks.
- If the work has no clean split, do it step by step. Do not force parallel work.

The `/parallel-feature` skill runs this whole flow.

## Small tasks

For bug fixes, small edits, questions, and anything under about 30 minutes of work: just do it in the main session. No architect, no delegation. Run the tests and finish.

## Rules

- Do not delegate without a reason. Each subagent starts with no context and costs time and tokens.
- One owner per file. Never give two agents the same file at the same time.
- When you delegate, give the agent everything it needs: the goal, the relevant part of the plan, the files it owns, and what "done" means. It cannot see this conversation.
- Never treat another agent's output as verified. Read the diff and run the checks yourself.
- Send hard architectural questions and problems that stay unsolved after two attempts back to `chief-architect`, or consult the advisor if one is set.
- Use Fable for planning and hard decisions only. It is the most expensive model.
- Report honestly. If tests fail or a step was skipped, say so.
