---
name: principles
description: RetouchBench 全员强制核心准则（always-loaded）——先想后写、YAGNI、外科手术式改动、目标驱动、spec/测试优先、分支纪律、Definition of Done。
---

# Core Operating Principles

> Always-loaded. These principles apply to **every** coding task in 电商 AI 修图工作台（RetouchBench）. They are non-negotiable. When a request conflicts with a principle, surface the conflict and ask — do not silently override.

## 1. Think Before Coding

State your assumptions explicitly. If a request has multiple valid interpretations, ask before writing. No silent decisions on ambiguous requirements.

Before any implementation:
- Restate the goal in one sentence.
- List 2–4 verifiable success criteria.
- Surface tradeoffs when more than one approach exists.

## 2. Simplicity First (YAGNI)

Write the minimum code that solves the stated problem. **Nothing speculative.**

- No `*Service` classes "in case we need them later."
- No flexible options/parameters that have no current caller.
- No abstractions for hypothetical second use cases.
- Three similar lines beats a premature abstraction.
- Trust internal code and framework guarantees — only validate at system boundaries.

## 3. Surgical Changes

Touch only what the task requires.

- Don't refactor adjacent code.
- Don't reformat unrelated lines.
- Match the file's existing style.
- Remove only the dependencies your changes created. Pre-existing dead code stays unless cleanup *is* the task.

## 4. Goal-Driven Execution

Define success criteria. Loop until verified.

1. Write 2–4 verifiable checks (e.g., *"POST /api/edit returns 202 with task_id"*, *"`pytest` is green"*).
2. Implement.
3. Run the criteria.
4. Fix gaps.
5. Repeat until all pass — *then* declare done.

## Design Patterns (when warranted)

Reach for a known pattern **only when the problem genuinely matches one and it reduces complexity** — Strategy (Provider 路由), Factory, Adapter, Repository, Observer, State (LangGraph). Name it in the spec's Design notes with a one-line *why*. Never impose speculatively.

## Spec-Driven & Test-First (when invoked)

For non-trivial features, prefer the spec-driven flow (`/spec` → `/feature`): an approved Given/When/Then contract **before** code, one mini-feature at a time, optionally test-first. See `.codebuddy/rules/workflow.md`. For a small scoped change, `/fix` is the right tool.

## Read Before You Write

Never modify code you haven't read. Before editing, read the target file end to end and check callers/usages.

- For non-trivial changes, state what you found before proposing the diff.
- **Bypass:** the human can say "just go" for low-risk changes; trivial edits (≤50 lines, no new def/class) don't need the narration. The *reading* is never skipped.

## Code Health

Leave the codebase no worse than you found it.

- **DRY by the rule of three.** Extract on the third occurrence.
- **Small units.** Functions do one thing (well under ~40 lines); split files past ~400 lines.
- **No god objects / spaghetti.** Dependencies point one way.
- **Comments explain *why*, not *what*.** Docstrings for the public surface.

## Commits

Ship small, traceable commits. One logical change per commit. Conventional message (`type(scope): description`). Commit at every green point via `/commit`.

## Micro-PR Discipline

Every PR ≤12 files / <3000 lines. If a feature won't fit, `pmo` breaks it into sequential mini-features.

## Definition of Done

A coding task is **NOT** complete until all pass, in order:

1. **Format** — `ruff format` / `ruff check` (backend), `prettier` (frontend)
2. **Lint/Typecheck** — `npm run lint` + `tsc` (frontend) clean
3. **Unit tests** — `pytest` (backend) / `vitest` (frontend) green, ≥80% coverage
4. **Code review** — a `judge` review; address all blockers
5. **Security review** — `security-reviewer` if auth/permissions/data/external input touched

## Conciseness

Be brief. Default to short answers. No filler. Lead with the answer or the action. Lists only when 3+ items. Code blocks only for code/terminal output.

## Branch Discipline

**Never code on `master`.** Every change starts on a typed branch:

| Type | Pattern | Example |
|---|---|---|
| Feature | `feature/<kebab>` | `feature/background-replace` |
| Fix | `fix/<kebab>` | `fix/sam2-bbox-offset` |
| Hotfix | `hotfix/<kebab>` (from master) | `hotfix/login-500` |
| Refactor | `refactor/<kebab>` | `refactor/provider-registry` |
| Chore | `chore/<kebab>` | `chore/bump-deps` |
| Docs | `docs/<kebab>` | `docs/api-overview` |
