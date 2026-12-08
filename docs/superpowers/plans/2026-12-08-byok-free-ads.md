# 免费 BYOK + 修图优先（第一版）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把产品改为免费工具 + 用户自带 Key + 静态赞助，且首屏与工具入口重新以修图为核心。

**Architecture:** 前端把 Key 保存在 `sessionStorage`，统一注入请求头；后端用 `ContextVar` 在单次请求中把 Key 注入 Provider，不进入参数、历史、SSE 或日志。首页直达工作台并预选工具，工作台继续保留 Konva/图层/批量核心能力。

**Tech Stack:** React 19 + TypeScript + Vite + vitest；FastAPI + Pydantic v2 + pytest。

## Global Constraints

- 不收费、不显示套餐/剩余/升级。
- Key 只存浏览器 `sessionStorage`；不进 URL/body/params/meta/history/SSE/日志。
- 不引入第三方广告脚本；广告仅本地 SVG + 明确“赞助”标识。
- 不改无关代码；不删测试；先写失败测试再实现。
- 当前 typed branch：`feature/agent-layer-eval`，工作区干净；用户已明确“按之前说的改动，先改动一版”，视为 Gate 1 批准。

---

## 白名单（本轮允许改动）

**文档**：`docs/specs/byok-free-ads/*`、`docs/superpowers/plans/2026-12-08-byok-free-ads.md`、`TASKS.md`、`HANDOFF.md`

**后端实现**：`backend/app/api/deps.py`、`backend/app/api/routes_edit.py`、`backend/app/api/routes_tools.py`、`backend/app/providers/base.py`、`backend/app/providers/registry.py`、`backend/app/providers/router.py`、`backend/app/providers/flux_fill.py`、`backend/app/providers/dashscope.py`

**后端测试**：`backend/tests/test_byok.py`

**前端实现**：`frontend/src/api/client.ts`、`frontend/src/pages/HomePage.tsx`、`frontend/src/pages/HomePage.css`、`frontend/src/pages/CreatePage.tsx`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/components/ToolConsole.tsx`、`frontend/src/components/ProviderSettings.tsx`、`frontend/src/components/SponsorBanner.tsx`、`frontend/src/components/ProviderSettings.css`、`frontend/src/components/SponsorBanner.css`、`frontend/public/ads/sponsor-workbench.svg`

**前端测试**：`frontend/src/pages/HomePage.test.tsx`、`frontend/src/pages/Pages.test.tsx`、`frontend/src/App.test.tsx`、`frontend/src/components/ToolConsole.test.tsx`、`frontend/src/api/client.test.ts`、`frontend/src/components/ProviderSettings.test.tsx`、`frontend/src/components/SponsorBanner.test.tsx`

**验证脚本**：`scripts/visual_check.mjs`

白名单之外的文件本轮不改；若发现必须改动，停在报告，不静默扩大范围。

---

### Task 42: 首页修图优先与工具直达

**Files:** Modify `HomePage.tsx`、`HomePage.css`、`CreatePage.tsx`、`EditorPage.tsx`、`ToolConsole.tsx` 与对应测试。

- [ ] Step 1: 写失败测试：首页主按钮、工具 URL 带 tool/prompt、模板 prompt URL、ToolConsole `initialTool`、EditorPage 解析 URL。
- [ ] Step 2: 运行相关 vitest，确认失败。
- [ ] Step 3: HomePage 增 hero 与 `home-start-retouch`/`home-upload-image`；工具/模板链接指向 `/editor?tool=...&prompt=...`。
- [ ] Step 4: ToolConsole 增加 `initialTool` prop；EditorPage 用 `useSearchParams` 解析并传给 ToolConsole。
- [ ] Step 5: CreatePage 上传后把 prompt/tool 透传到 `/editor`。
- [ ] Step 6: 运行相关 vitest 全绿，micro-commit。

### Task 43: 前端 BYOK、去收费展示、静态赞助位

**Files:** Modify `client.ts`、`EditorPage.tsx`、`App.test.tsx`、`client.test.ts`；Create `ProviderSettings.*`、`SponsorBanner.*`、SVG 与测试。

- [ ] Step 1: 写失败测试：sessionStorage 保存/清除、请求头注入、无套餐文案、赞助位本地资源与“赞助”标识。
- [ ] Step 2: 运行相关 vitest，确认失败。
- [ ] Step 3: `client.ts` 导出 BYOK 配置函数与 `baseHeaders()`，替换 5 处裸 fetch header。
- [ ] Step 4: 新建 ProviderSettings 与 SponsorBanner 组件；EditorPage 挂载入口并移除 usage 展示与套餐提示。
- [ ] Step 5: 运行前端全量测试、tsc/lint/build，micro-commit。

### Task 44: 后端请求级 Key

**Files:** Modify `deps.py`、`routes_edit.py`、`routes_tools.py`、provider 5 文件；Create `backend/tests/test_byok.py`。

- [ ] Step 1: 写失败测试：Header Key 被 Provider 使用、不在响应/历史/SSE、无 Key 回落、异常脱敏。
- [ ] Step 2: 运行相关 pytest，确认失败。
- [ ] Step 3: `deps.py` 增加 `ProviderContext`/ContextVar/header 构造与 context manager。
- [ ] Step 4: `registry.get_provider(name, api_key=None)` 与 `router.resolve_provider` 透传；真实 Provider 实例 key 优先。
- [ ] Step 5: routes 在工具调用外层进入 provider context；SSE 使用 `to_thread` 保证上下文传递。
- [ ] Step 6: `redact_key` 脱敏厂商异常；运行后端全量 pytest，micro-commit。

### Task 45: 验证与文档闭环

- [ ] Step 1: 更新 `scripts/visual_check.mjs`：首页主按钮/赞助位、工作台模型设置入口断言。
- [ ] Step 2: 后端 pytest、前端 vitest、tsc/lint/build、真机三断点。
- [ ] Step 3: security-reviewer 审 BYOK Key 流转；judge 对照 contract。
- [ ] Step 4: 更新 `TASKS.md`、`HANDOFF.md`、features.json，commit。
