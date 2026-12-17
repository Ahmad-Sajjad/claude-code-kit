---
name: parallel-feature
description: Build a substantial feature with backend, frontend and tests worked on at the same time by separate subagents, after an approved architecture plan.
disable-model-invocation: true
argument-hint: [feature description]
---

Build this feature using parallel workstreams:

$ARGUMENTS

Follow these steps in order. Do not skip a step.

## Step 1 - Plan

Delegate to the `chief-architect` subagent. Give it the full requirement above. Ask for its normal plan, and make sure the plan includes:

- The API contract: each endpoint or function, its inputs, outputs, and errors.
- Workstreams: which work can run at the same time, and which must wait.
- File ownership: the exact files or folders each workstream owns. No file may appear in two workstreams.

## Step 2 - Approval

Show the plan to the user. Stop and wait. Do not write any code until the user approves.

## Step 3 - Decide if parallel is worth it

Run work in parallel only if all of these are true:

- There are at least two workstreams that do not need each other's output.
- No file is shared between them.
- The API contract is fixed.

If not, say so in one line and build it step by step in the main session instead. That is a good result, not a failure.

## Step 4 - Build in parallel

Launch the workstreams in a single message so they run at the same time. Use at most three workers:

- `backend-developer` - the backend workstream.
- `frontend-developer` - the frontend workstream, built against the API contract.
- `qa-engineer` - writes tests from the acceptance criteria. It owns test files only.

Each worker cannot see this conversation. Give each one:

- Its part of the plan.
- The full API contract, word for word.
- The list of files it owns, and a clear rule: do not edit any other file.
- What "done" means.

Shared files (routes index, shared types, config, package files, lock files, migrations list) belong to you, the main session. No worker edits them. Workers report what they need added, and you add it in Step 5.

## Step 5 - Integrate

When all workers are done:

1. Read every diff. Do not trust the summaries.
2. Make the shared-file changes the workers asked for.
3. Check that frontend and backend match the API contract. Fix mismatches yourself.
4. Run type check, lint, and the full test suite. Fix failures.

## Step 6 - Test and review

1. Delegate to `qa-engineer` to check the integrated result against the acceptance criteria.
2. Run `git diff` yourself, then delegate to `code-reviewer` with the changed files, the diff, the plan, and the QA report.
3. Fix Critical and Major findings.

## Step 7 - Report

Tell the user:

- What was built, by which workstream.
- Whether work really ran in parallel or was done step by step, and why.
- Test results, with real output.
- The review verdict and any open findings.
- Anything not done.
