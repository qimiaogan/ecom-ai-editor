# billing — 契约（模式 B）

目标：订阅套餐由服务端签发/变更，变更写审计并让旧 token 立即失效；前端提示重新登录。

## 场景
- @s1 管理员（`ADMIN_USERS`）可通过 `POST /api/billing/plan` 变更他人套餐；默认无管理员（403 fail-closed）。
- @s2 `GET /api/billing/plan` 返回本人套餐与版本；`GET /api/billing/status` 允许**旧 token** 读取同一状态用于提示。
- @s3 变更写 `billing_audit`（actor/target/from_plan/to_plan/ts），`GET /api/billing/audit` 仅管理员可读。
- @s4 JWT 带 `pv`（套餐版本）；版本落后 → 业务接口 401，需重新登录；畸形 pv → 401（不 500）。
- @s5 套餐与版本以 DB 为唯一事实源（多 worker/重启一致），升级重置当日用量、降级保留、切回不重复重置（高水位）。
- @s6 前端对比 `retouch.plan` 本地基线，发现套餐变化提示「请重新登录」。

## 边界
- @b1 管理员不得改自己的套餐；生产禁止把内置 `demo` 账号设为管理员；管理员口令用独立 `ADMIN_PASSWORD_HASH`，不复用 demo。
- @b2 `USER_PLANS` 配置仍作为无 DB 订阅记录时的回退；`effective_plan` 与 `/billing/plan` 读同一事实源。
- @b3 DB 不可用时套餐变更/审计读取返回 503（fail-closed），不静默放行。
- @b4 未知套餐 400；非管理员 403。

## 验证
`backend/tests/test_billing.py` 10 例（升级/旧 token 作废/降级高水位/审计/越权/畸形 pv/管理员隔离）、前端 `App.test.tsx` + `api/client.test.ts`（`/billing/status` 路径）；全量 pytest **164 passed / 1 skipped**、vitest **27 passed**。
安全与评审闭环见 `progress/billing.review.md`。
