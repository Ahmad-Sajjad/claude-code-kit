# Project: NestJS API

This file tells Claude Code how this project works. Edit it to match your repo. Keep it short and true.

## Stack

- NestJS with TypeScript
- Database: PostgreSQL via an ORM (Prisma or TypeORM, change to what you use)
- Validation: `class-validator` and `class-transformer` with a global `ValidationPipe`
- Tests: Jest (unit) and Supertest (e2e)
- Package manager: npm

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Dev server | `npm run start:dev` |
| Type check | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Unit tests | `npm test` |
| E2E tests | `npm run test:e2e` |
| Build | `npm run build` |
| New migration | see your ORM (for example `npx prisma migrate dev --name <name>`) |

Run type check, lint and the tests for what you touched before you say a task is done.

## Folder layout

- `src/<feature>/` one module per feature: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, `entities/`.
- `src/common/` guards, interceptors, filters, pipes, decorators.
- `src/config/` configuration, read from environment variables.
- `test/` e2e tests. Unit tests sit next to the code as `*.spec.ts`.

## Coding rules

- Controllers stay thin: parse input, call a service, return the result. Logic lives in services.
- Every request body, query and param has a DTO with validation decorators. Use `whitelist: true` and `forbidNonWhitelisted: true`.
- Protect routes with guards. Check ownership of the resource, not only that the user is logged in.
- Use dependency injection. No `new SomeService()` inside other services.
- Throw Nest HTTP exceptions (`NotFoundException`, `ForbiddenException`) with clear messages. Never leak stack traces or SQL errors to clients.
- Use the ORM or parameterized queries. Never build SQL from strings.
- Config and secrets come from `ConfigService`, never hard-coded.
- Type everything. No `any`.

## Testing rules

- Each service method gets unit tests with mocked dependencies.
- Each endpoint gets an e2e test for success, bad input (400), no auth (401) and wrong user (403/404).
- Do not delete or skip a failing test to get a green run. Report it.

## Never

- Never commit `.env*` files except `.env.example`.
- Never edit a migration that has already run. Add a new one.
- Never turn off `ValidationPipe` or auth guards to make something work.
- Never add a dependency without saying why.
