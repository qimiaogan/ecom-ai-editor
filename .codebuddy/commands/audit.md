---
description: Code-quality + security audit of the codebase, a path, or a branch diff (judge + security-reviewer).
argument-hint: "[path or branch]"
---

# /audit

Run a comprehensive code-quality + security audit on the codebase or a specific scope.

## Usage

```
/audit                    # entire codebase
/audit <path>             # specific dir or file
/audit <branch>           # specific branch's diff against master
```

## Steps

### Phase 1: Plan
1. Identify files in scope
2. Check repo size: total / recently changed files
3. List the audit categories

### Phase 2: Code review
Spawn `judge` against the scope. Capture findings.

### Phase 3: Security review
Spawn `security-reviewer` against the scope (mandatory if auth/data/external input in scope). Capture findings.

### Phase 4: Test health
- `pytest` (backend) / `vitest` (frontend) — all green?
- Coverage ≥80%?
- Untested critical paths?

### Phase 5: Tooling health
- `ruff check` / `npm run lint` clean?
- Dependency security: `pip-audit` (backend) / `npm audit` (frontend) — known CVEs?

## Output
```markdown
# Audit Report: <scope> — <date>
## Summary
- Critical: <n> · High: <n> · Medium: <n> · Low: <n>
## Findings (grouped by severity)
...
## Recommended actions
1. ...
```
