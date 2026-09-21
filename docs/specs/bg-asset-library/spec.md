# bg-asset-library — Spec

> 用户批准本契约（Gate 1）后，orchestrator 才派 specialist 实现。每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。
> 边界情况为一等公民：@b1–@b7 必须全部有测试与明确错误码。

## Problem
当前 `background_replace` 的背景完全由 prompt 驱动 AI 生成，用户无法复用一组**真实电商背景图**（棚拍/场景/纯色卡）。真实素材库是产品差异化与"可控出图"的关键，也能在 `FORCE_MOCK` 下省模型调用。

## Goal
新增轻量「背景素材库」：用户上传背景图 → 换背景时可选「素材模式」（用素材图作背景，替代 prompt 生成），仍走 `deai` 去痕融合保证产品像素不变、接缝不可见。YAGNI：先支持上传/列举/选用/删除 + owner 隔离，不做标签体系/CDN/矢量检索（后续 MF）。

## Success criteria
- 背景素材可上传、列举、选用、删除，且按 owner 隔离（IDOR 防护，承接 HANDOFF ⑥）。
- `background_replace` 同时支持 `prompt` 模式与 `bg_asset_id` 模式；素材模式不调用生成模型（省成本、可离线）。
- 全链路有单测（mock provider + 素材 store），`npm test` / pytest 绿。

## Decisions
- 存储：复用 `core/store.py` 加 `bg-assets/` 前缀 + owner 注册表（与图像/批量同机制，不加新依赖）。
- 端点：`POST /api/assets/background`（上传）、`GET /api/assets/background`（列举本人）、`DELETE /api/assets/background/{id}`（删本人）、`background_replace` 增 `bg_asset_id` 参数。
- 融合：素材模式 `provider` 不调用，直接把素材图 resize/cover 成画布背景，再 `deai(img, bg_canvas, mask)` 保留产品像素。
- 前端：ToolConsole 换背景增加「背景素材」选卡（上传 + 列表 + 选中即传 `bg_asset_id`）。

## Out of scope（本 MF 不做）
- 素材标签/分类、CDN 分发、向量检索、共享公共素材库、素材市场。
- 批量面板（BatchConsole）的素材模式（后续 MF，本 MF 仅在单图 ToolConsole 暴露）。

## Open questions（Gate 1 前确认）
- 素材默认大小上限 10MB 是否合适？
- 删除素材后引用该素材的历史结果是否需级联处理（本 MF 不级联，仅拒绝新引用）？
