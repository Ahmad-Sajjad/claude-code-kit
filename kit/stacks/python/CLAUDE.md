# Project: Python app

This file tells Claude Code how this project works. Edit it to match your repo. Keep it short and true.

## Stack

- Python 3.11+
- Web framework: FastAPI (change to Django, Flask or "none" for a CLI or library)
- Dependencies: `uv` with `pyproject.toml` (swap for pip or poetry if you use them)
- Tests: pytest
- Lint and format: ruff. Types: mypy

## Commands

| Task | Command |
| --- | --- |
| Install | `uv sync` |
| Run | `uv run uvicorn app.main:app --reload` |
| Lint | `uv run ruff check .` |
| Format | `uv run ruff format .` |
| Type check | `uv run mypy .` |
| Tests | `uv run pytest` |

Run lint, type check and the tests for what you touched before you say a task is done.

## Folder layout

- `app/` (or `src/<package>/`) application code.
- `app/api/` routes. `app/services/` business logic. `app/models/` data models and schemas.
- `tests/` pytest tests, mirroring the app layout.
- `pyproject.toml` dependencies and tool config.

## Coding rules

- Type hints on every function. Keep mypy clean.
- Validate input with Pydantic models at the edges (API, CLI, files).
- Keep routes thin. Logic goes in services that are easy to test.
- Use the ORM or parameterized queries. Never build SQL with f-strings.
- Read config and secrets from environment variables (for example `pydantic-settings`). Never hard-code them.
- Catch specific exceptions. No bare `except:`. Log errors with context, never secrets.
- Use `pathlib` for paths so code works on Windows, macOS and Linux.

## Testing rules

- Every bug fix gets a test that fails before the fix.
- Test bad input and error paths, not only the happy path. Use fixtures, not real external services.
- Do not delete or skip a failing test to get a green run. Report it.

## Never

- Never commit `.env*` files except `.env.example`, or virtual env folders.
- Never install packages globally. Add them to `pyproject.toml`.
- Never silence ruff or mypy errors without a comment saying why.
- Never add a dependency without saying why.
