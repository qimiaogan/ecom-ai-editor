---
name: backend-style
description: RetouchBench 后端代码风格约束（Python 3.11+ / FastAPI / LangGraph / SQLAlchemy 2）——统一响应 R<T>、命名、日志、依赖边界、Definition of Done。
---

# Code Style — 电商 AI 修图工作台（RetouchBench）

> Applies to: `backend/**`. Python 3.11+, FastAPI, LangGraph, Pydantic v2, SQLAlchemy 2, Alembic, Redis, MinIO.

## Code Formatting

- **Line length:** 100 chars
- **Formatter:** `ruff format`
- **Linter:** `ruff check`
- Run after every change: `ruff format && ruff check`

## File Organization

```
backend/
├── app/
│   ├── main.py            # FastAPI app factory
│   ├── api/               # routes (v1/)
│   ├── schemas/           # Pydantic request/response
│   ├── models/            # SQLAlchemy ORM
│   ├── services/          # business logic (edit, project, batch)
│   ├── providers/         # ImageProvider impls + registry (Strategy)
│   ├── graph/             # LangGraph state graphs
│   ├── workers/           # ARQ/Celery task consumers
│   ├── core/              # config, security, db, minio, redis clients
│   └── tests/             # pytest (mirror app/ layout)
```

- Imports always at the top. One public class/function per module unless tightly coupled.
- Naming: `snake_case` for functions/vars, `PascalCase` for classes, `UPPER` for constants. File names match the primary export.

## Functions & Classes

- Single responsibility. Aim for O(1)/O(n); use dict/set for membership.
- Public functions get a docstring; complex ones get Args/Returns.
- **Type hints everywhere** (Python is typed here). `mypy`/`ty` clean.

## Validation

- Validate at the boundary (Pydantic schema, FastAPI dependency). Don't re-validate downstream.
- Trust internal code and framework guarantees.

## Error Handling

- Raise specific exceptions (`raise ValueError`, custom `AppError`), not generic `Exception`.
- Catch only what you can handle. Let unexpected errors propagate to the handler.
- Never silently swallow (no bare `except:`).

## Async & Workers

- Routes are `async def`; DB/IO via async drivers (`asyncpg`, `aioredis`/`redis.asyncio`).
- **GPU/model work NEVER runs in the request handler** — enqueue an ARQ/Celery job, return `202 {task_id}` + SSE URL.
- Worker jobs idempotent: pass IDs/primitives, not live objects. Retries with backoff; dead-letter on exhaustion.

## Provider abstraction

- All model calls go through `ImageProvider` (Strategy). Impls in `providers/`. Route asks the **registry**, never a model SDK directly.
- Model API keys from env/config; never in call sites or logs.

## Storage

- PostgreSQL via SQLAlchemy 2 (async `AsyncSession`). Migrations via Alembic only — no raw DDL in code.
- Images/results in MinIO (`boto3`); object keys validated against a pattern (no user-controlled path traversal).
- Redis for task state + SSE Pub/Sub channel.

## Testing

- `pytest`, `pytest-asyncio`. One assertion per test when reasonable.
- Naming: `test_<thing>_when_<cond>_then_<result>`.
- Use in-memory SQLite for DB tests; mock only `ImageProvider` and external HTTP (httpx MockTransport).
- Coverage target: ≥80% on changed logic.

## Anti-patterns to avoid

- `*Service` classes wrapping a single function "in case we need more later"
- Premature abstractions — three similar lines beats a Strategy
- Catching exceptions just to re-raise with a different message
- Wide `try/except` hiding real errors
- Mocking the DB when in-memory SQLite would do
- Blocking the event loop with `subprocess`/`requests` (use async + queue)
