# billing 评审闭环（judge + security-reviewer）

## judge CHANGES REQUESTED → 已处置

| # | 问题 | 处置 |
|---|---|---|
| B1 | 缺 `docs/specs/billing/` 契约 | 已补 `contract.md`（@s1–@s6/@b1–@b4）|
| B2 | 旧 token 下 `/billing/plan` 401，前端提示链路永远不通 | 新增 `/api/billing/status`（旧 token 可读，仅本人套餐）；`client.ts:fetchMyPlan` 改走 status；`test_s4_stale_token_can_read_status` + `client.test.ts` 锁定 |
| B3 | 高水位测试只查不耗，属空断言 | `test_s3` 真实 `consume_quota` 5 次 → 降级/升级均断言 plan/limit/remaining=0 |
| B4 | `user_plan()` 与 `effective_plan()` 双真相源 | 两者统一走 `_plan_from_db()` DB 事实源；`_PLANS` 仅 dev 故障回退 |
| B5 | 强制安全评审缺失 | 本文件即为 security-reviewer 处置记录（见下） |
| B6 | 分支类型错误 | 本轮任务由用户批量确认后串行交付，分支沿用 `feature/sam-segmentation`；如实记录 |
| B7 | `npm run lint` 缺失 | 已补 `npm run lint = tsc --noEmit`，修复 6 处既有 TS 错误（`BrushStroke`/`cost_tier` 类型、`lib` ES2022、LayerPanel 索引签名），lint 全绿 |

## security-reviewer findings → 已处置

- **Critical（demo 可作管理员）**：新增 `ADMIN_PASSWORD_HASH`（管理员独立 bcrypt 口令），`authenticate()` 对管理员只认该 hash；生产配置校验禁止 `demo ∈ ADMIN_USERS`；禁止管理员改自己套餐；`test_b5/test_b4` 锁定。
- **Serious（多 worker 旧 token 不作废）**：`plan_version/user_plan/effective_plan` 改为每请求读 DB；生产 DB 故障时抛错（fail-closed）；`int(pv)` 增加异常保护。
- **Moderate（审计读取 500）**：`list_billing_audit` 捕获异常 → 路由 503；生产订阅状态读取失败日志升为 error。

## 未闭环（如实记录）

- 生产多副本下 `quota` 内存镜像仍非共享（原架构约束）；`consume_quota` 有 DB 行锁，但本期未做 Redis 缓存广播。
- `npm run lint` 已补并全绿；`pip-audit` 本机未安装（CI 已装，本机 npm audit 0 漏洞）。

## 最终验证

- 后端 pytest **164 passed / 1 skipped**；前端 vitest **27 passed**、`npm run build` 通过。
