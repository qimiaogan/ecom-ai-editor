# session-history-audit — Spec
2026-09-21

## Problem
每次编辑结果只存 `res:` 键，无历史记录：用户无法回看/撤销，也无法审计「谁在什么图做了什么」。

## Goal
记录 per-user 编辑历史 + 提供结果图检索（owner 隔离），支撑撤销重做与审计。

## Success criteria (verifiable)
- 执行工具后历史 +1（含 tool / result_id / image_id）
- 列举仅本人（他人记录不可见）
- 历史倒序（最新在前）
- 跨用户取他人结果图 → 404（IDOR 防护）
- `limit` 截断（默认 50，上限 200）
- 空历史返回空列表

## Decisions
- 内存历史，复用 `core/store`（无新存储依赖）；PG 持久化审计留待后续
- 结果图复用 `res:{result_id}` 键 + owner 校验，撤销重做即「加载某历史结果作为工作图」
- `limit` 入参校验，越界回退默认

## Out of scope
- PG 持久化审计、像素级操作 diff、多人协作历史

## Design notes
- Repository 模式：`store` 统一历史与结果归属；无 Strategy
