# batch-console — Spec
2026-09-21 | 七层流 ② pmo

## Problem
电商运营常需把同一套修图（换背景 / 改色 / 去杂物）套用到一批商品图，并一次性导出多平台投放尺寸（1:1 / 3:4 / 4:5 / 9:16 / 16:9）。当前前端只有单图工具控制台（tool-console），批量只能逐张点，且无法一键交付多尺寸 ZIP。

## Goal
在工具控制台同构的纯前端面板上，支持「多选图片 + 选工具 + 选多尺寸 → 一键批量执行 → 下载 ZIP」，并显式处理空选 / 超量 / 非法 id / 下载过期等边界。

## Success criteria (verifiable)
- 选中 N 张图 + 工具 + 参数 → `POST /api/batches` 返回 `zip_id`（@s3 实测通过）
- 勾选多尺寸 → 返回 `results[].sizes` 非空，ZIP 内含各尺寸 PNG（@s4 实测通过：4 个 PNG 入包）
- `GET /api/batches/{zip_id}/download` → `application/zip`（@s5 实测通过：http=200）
- 边界：空选 / 超量 / 含非法 id（404）/ 下载过期（404）/ 无 ratios（sizes 空）均有显式提示，不静默（@b1–@b9，核心已实测）

## Decisions
- **纯前端**，复用后端已实现的 `/api/batches`；不改后端（YAGNI：后端已齐备）
- 多图选择在 `App` 维护 `images[]` 数组，BatchConsole 接收该数组做多选，不新建图库模块
- 投放尺寸为产品常量（1:1 / 3:4 / 4:5 / 9:16 / 16:9），前端常量定义，非工具专属表单（不违反「不硬编码工具表单」）
- 批量 = **all-or-nothing**（后端当前语义：任一 `image_id` 非法即整批 404；工具报错整批 502）。前端明确告知用户，不在前端做部分重试（@b3 / @b8）

## Out of scope
- 后台异步任务队列 / 进度条（后端同步返回 `zip_id`，无任务态；SSE 进度为后续 MF）
- 图库持久化 / 跨会话保留
- 后端所有权校验 / 速率限制（记 security-reviewer 待办，后端 MF 处理）
- 单图失败部分继续（当前后端不支持）

## Open questions
- 批量上限 N：暂定 50（前端拦截），可后续配置化
- ZIP 体积上限：依赖后端 / MinIO，前端仅提示下载失败

## Design notes
- **no pattern** — 单端点编排：BatchConsole 复用 `listTools` + `ParamField` 组件生成表单，仅新增对 `POST /api/batches` 的调用与 ZIP 下载。无第二调用方，无需 Strategy / Factory。
