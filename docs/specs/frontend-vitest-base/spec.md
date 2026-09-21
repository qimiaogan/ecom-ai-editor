# frontend-vitest-base — Spec

2026-09-21 | 七层流 · 队列首项（对齐 provider-flux 后 judge 指出的 nit：前端无测试基座）

## Problem
后端有 `pytest` 全绿（44 passed），但**前端零测试**。judge 评审 batch-console 时明确指出 nit：前端无 `vitest` 基座，批量守卫（空选/超量拦截）仅靠人工肉眼验收，无自动化回归。违反框架 `.codebuddy/rules/workflow.md`「覆盖率 ≥80%、每条 @s 必须有测试」。

## Goal
为前端补齐最小可用的 `vitest` 测试基座，并用它锁定 `BatchConsole` 的两个关键边界守卫（空选拦截 @b1、超量拦截 @b2），让前端改动可被自动化回归守护。

## Success criteria (verifiable)
- SC1 `npm test`（vitest run）可启动并执行套件，exit 0（基座可用）。
- SC2 空选点击运行 → 不调用 `api.createBatch`，显示「请至少选择 1 张图片」。
- SC3 选中 >50 点击运行 → 不调用 `api.createBatch`，显示「单次最多 50 张…」。
- SC4 合法选中（1~50）+ 已选工具点击运行 → 调用 `api.createBatch`（mock 验证）。

## Decisions
- **基座选型 `vitest` + `@testing-library/react` + `jsdom`**：与现有 Vite 构建链同源（vite 已在用），零额外构建配置，框架原生支持 JSX/TS。YAGNI：不引入 jest / cypress。
- **api 用 `vi.mock` 隔离**：测试不触真实后端，创建批次以 mock `createBatch` 断言调用，符合「测试真打中代码路径、mock 仅外部边界」。
- **只测守卫，不测 UI 细节**：首版锁定 @b1/@b2/@s7（运行门控）这类高价值边界；完整渲染/下载交互留后续 MF。

## Out of scope
- 后端测试（已有 pytest，不在此 MF）。
- 全组件 80% 覆盖（首版仅 BatchConsole 守卫；后续 MF 扩覆盖）。
- e2e / 视觉回归（留待部署侧）。

## Open questions
- 无（基座选型与范围已定）。

## Design notes
- **no pattern — 单一调用点**：测试基座 + 组件单测，无 Strategy/Factory 需求。`api` 经 `vi.mock` 桩接，组件内 `run()` 闭包直接驱动。
