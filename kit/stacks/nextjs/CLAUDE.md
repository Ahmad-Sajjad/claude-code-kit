# Project: Next.js app

This file tells Claude Code how this project works. Edit it to match your repo. Keep it short and true.

## Stack

- Next.js (App Router) with React and TypeScript
- Styling: Tailwind CSS (change if you use something else)
- Data: server components and route handlers in `app/api/`
- Tests: Vitest for units, Playwright for end-to-end
- Package manager: npm (swap the commands below for pnpm or yarn if needed)

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Dev server | `npm run dev` (http://localhost:3000) |
| Type check | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Unit tests | `npx vitest run` |
| E2E tests | `npx playwright test` |
| Build | `npm run build` |

Run type check, lint and the tests for what you touched before you say a task is done.

## Folder layout

- `app/` routes, layouts and pages. `app/api/` route handlers.
- `components/` shared UI. Reuse before you create.
- `lib/` server and shared helpers (data access, auth, utils).
- `public/` static files.
- `tests/` or `*.test.ts(x)` next to the code.

## Coding rules

- Server components by default. Add `"use client"` only when the component needs state, effects or browser APIs.
- Fetch data on the server. Never call your own API routes from server components.
- Validate every request body and query in route handlers and server actions (for example with zod).
- Check auth and permissions in every route handler and server action, not only in middleware.
- Secrets only in server code via `process.env`. Only `NEXT_PUBLIC_*` variables reach the browser, so never put a secret there.
- Handle loading, empty and error states (`loading.tsx`, `error.tsx`, empty lists).
- Use `next/image` and `next/link`. Keep pages accessible: labels, alt text, keyboard support.
- Type everything. No `any`.

## Testing rules

- Every bug fix gets a test that fails before the fix.
- Test route handlers and server actions with bad input and without auth, not only the happy path.
- Do not delete or skip a failing test to get a green run. Report it.

## Never

- Never commit `.env*` files except `.env.example`.
- Never disable TypeScript or ESLint errors to make a build pass.
- Never add a dependency without saying why.
- Never change the database schema without a migration.
