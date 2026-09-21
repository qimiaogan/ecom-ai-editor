---
description: Skeptical self-review of your own uncommitted diff — re-read the request, read every changed line, actually run it, fix what you find.
argument-hint: "[branch range]"
---

# /verify

A skeptical self-review of your **own** uncommitted work before you call it done. "Should work" is not a status — `/verify` is how you earn "done." Run it after implementing and before `judge` or the commit.

## Usage

```
/verify                       # review the current uncommitted diff
/verify master...HEAD         # review a branch range
```

## The pass

### 1. Did you do what was actually asked?
Re-read the original request — and the contract scenarios if any — the words, not your memory. Cut the drift: features nobody asked for → remove; adjacent code "improved" → revert; a different problem solved → solve the right one.

### 2. Read the diff, line by line
`git diff` (or `git diff master...HEAD`). Read **every changed line** as if defending it in review: logic that pattern-matches but isn't right; edge cases (null/empty/boundary; image: empty upload, huge file, bad MIME); dead code; copy-paste seams; hardcoded values that should be config; loose `any` types.

### 3. What's missing?
- **Tests** — updated *and* run. New behavior earns a new test.
- **Callers** — if you changed a signature, check every reference.
- **TODO/FIXME** — resolve or name the debt.
- **The sad path** — errors, timeouts, partial failures, queue exhaustion.

### 4. Actually run it
- Backend: `ruff format && ruff check && pytest` — clean, green.
- Frontend: `npm run lint && npm run typecheck && vitest run` — clean, green.
- The real flow — exercise the feature (browser / API call), check console/logs for errors you'd wave off.

If you genuinely can't run something here, **say so explicitly** — don't substitute confidence for verification.

### 5. Fix what you find, then re-review the fix
Don't just list problems — fix them. Re-review with the same skepticism. Loop until the success criteria actually pass.

## Output
A short verdict: what you checked, what you ran and its result, what you found and fixed, and anything you couldn't verify and why. A clean pass is a real outcome.
