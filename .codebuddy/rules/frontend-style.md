---
name: frontend-style
description: RetouchBench 前端代码风格约束（React 19 + react-konva + Ant Design 5 + Vite + TypeScript strict）——组件/工具命名、Konva 画布、状态、API 封装、lint 纪律。
---

# Frontend Code Style — 电商 AI 修图工作台（RetouchBench）

> Applies to: `frontend/**`. React 19 + TypeScript strict + Vite + react-konva + Zustand + Ant Design 5.

## Code Formatting

- **Line length:** 100 chars (120 for JSX)
- **Formatter:** prettier
- **Linter:** eslint
- **Quotes:** single · **Semicolons:** yes · **Trailing commas:** ES5 · **Indent:** 2 spaces

## File Organization

```
frontend/
├── src/
│   ├── components/        # reusable UI (panels, toolbars, modals)
│   ├── canvas/            # react-konva Stage/Layer/Image/Selection/Compare
│   ├── features/          # feature pages / routes
│   ├── store/             # Zustand slices (project, layers, selection, agent)
│   ├── lib/               # api client, hooks, utils
│   ├── types/             # shared TS types
│   └── __tests__/         # vitest (or co-located *.test.tsx)
```

## Components

- One component per file. File name matches component name. Props typed.
- Keep components small (<200 lines). Extract sub-components/hooks when they grow.
- No prop drilling >2 levels — lift to Zustand or composition.

## Canvas (react-konva) — product core

- Editor canvas = `<Stage><Layer>` from react-konva. Base image is an immutable `<Image>` layer.
- AI results are separate `<Layer>`(s) so users can do deterministic ops (move/scale/adjust/opacity) without touching the base.
- Selection mask coordinates normalized to [0,1]; map to pixels on render/export.
- Performance: `listening={false}` on static layers; throttle drag; thumbnail preview for huge images.

## State

- Local state for local concerns; shared → Zustand slices. Server state via `react-query` (TanStack Query) — don't reimplement caching/loading.
- Agent dock state (plan steps, progress) in a dedicated store slice fed by SSE.

## Event Handling

- Debounce input handlers for sliders/search.
- Always handle loading/error states, not just happy path.

## API Integration

- Centralize API calls in `lib/api/` (typed axios/fetch wrapper). No scattered `fetch` in components.
- SSE via `EventSource` or `fetch` stream consumed in a hook; shared error handler.

## Accessibility

- Every interactive element has an accessible name. Focus order matches visual order. Canvas toolbar navigable by keyboard. WCAG AA contrast.

## Testing

- `vitest` + RTL. Unit-test pure functions/hooks; component-test interactions (click/type/submit), not implementation. Mock at the network boundary.

## Anti-patterns to avoid

- Inline styles instead of design tokens (antd theme + Tailwind scale)
- `useEffect` for derived state — use `useMemo`/compute on render
- Direct DOM manipulation — use refs/Konva idioms
- Massive prop interfaces — split components
- Mutating the base image in place (AI results must be separate layers)
