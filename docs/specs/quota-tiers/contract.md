# quota-tiers — 契约（模式 B）

目标：订阅多档每日额度（free/pro/max），套餐只能由服务端签发/配置，客户端无法自述放大。

## 场景
- @s1 `QUOTA_TIERS="pro:300,max:1000"` 解析为档位映射；free 档沿用 `QUOTA_DAILY`。
- @s2 JWT 由服务端签发时带 `plan` claim；缺失 claim 回落 `DEFAULT_PLAN`。
- @s3 `GET /api/usage` 返回 `{plan, limit, used, remaining}`，需鉴权，且为**纯读**（不得重置计数）。
- @s4 仅**升级**档位重置当日计数；降级保留已用量，切回高档不再清零（高水位防振荡绕过）。
- @s5 单图、批量、同步换背景、SSE 换背景均按当前档位计量；超额 429。
- @s6 配置 `USER_PLANS` 后以服务端订阅关系覆盖 token claim；未分配用户一律免费档。
- @s7 前端头部展示当前套餐与剩余额度。

## 边界
- @b1 `QUOTA_TIERS` 格式非法或引用未知档位 → 启动失败，不静默降级。
- @b2 未知/伪造 plan → 免费档；plan claim 非字符串亦回落免费（不 500）。
- @b3 降级后剩余额度 clamp 到 0，不允许负值与继续消费。
- @b4 DB 故障时生产 fail-closed（沿用既有语义）；多进程下仍由 `FOR UPDATE` 行锁防超发。
- @b5 文生图尺寸上限 64~2048 且面积 ≤400 万像素；单图/批量端点 400 拒绝（A04 滥用边界）。

## 测试
`backend/tests/test_quota_tiers.py`（11 例）、`backend/tests/test_generate_limits.py`（2 例）、前端 `App.test.tsx`（1 例）。
