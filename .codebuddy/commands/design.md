---
description: Design workflow for a new UI feature — ui-designer wireframes and component specs before any code.
argument-hint: "<feature description>"
---

# /design

Start the design workflow for a new UI feature (three-pane editor, selection overlay, compare slider, agent dock, batch queue).

## Usage

```
/design <feature description>
```

## Workflow

1. **Gather requirements** — what, who, problem, constraints.
2. **Review existing patterns** — `docs/design-system/` if present.
3. **Spawn `ui-designer`** to produce wireframes + component specs.
4. **Pause for user approval** before handoff to `frontend-dev`.
5. After approval, route to `frontend-dev` for implementation.
