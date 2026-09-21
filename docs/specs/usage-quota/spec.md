# usage-quota — Spec
2026-09-21

## Problem
无用量控制：任意登录用户可无限调用生成/编辑类工具（GPU/模型成本），无法支撑订阅与计费。

## Goal
引入 per-user 日配额计数 + 超额 429 拦截，为订阅/计费打地基。

## Success criteria (verifiable)
- 新用户剩余配额 = `quota_daily`（默认 100）
- 每次工具执行消耗 1 单位；批量为 N 张消耗 N 单位
- 剩余 = 0 再调用返回 429
- 跨自然日自动重置
- `quota_daily = 0` 配置下首调即 429

## Decisions
- 内存计数，复用 `core/store`（无新存储依赖）；PG 持久化留待订阅 MF
- 按自然日重置（`date.today().isoformat()`）
- 配额命中即拦截，绝不静默降级或返回 200
- 配额作用于工具执行（`run_tool` / `run_batch`）；编辑/上传端点不在本 MF 范围

## Out of scope
- 多档订阅套餐、真实计费、PG 持久化、按 `cost_tier` 差异化配额

## Open questions
- 订阅档位如何映射 `quota_daily`（后续 MF）

## Design notes
- Repository 模式：`store` 统一配额计数入口；无 Strategy（单一计数逻辑）
