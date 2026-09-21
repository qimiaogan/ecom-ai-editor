# usage-quota — 评审裁决（judge + security-reviewer）

> 本 MF 由 orchestrator 派单、specialist 实现、Tester 端到端验证后，judge 与
> security-reviewer 对照 `contract.md` 出具裁决。结论：**0 blocker / 0 moderate**，可 micro-commit。

## judge 裁决（对照 contract）

| 契约条目 | 测试 / 实现落点 | 结论 |
|---|---|---|
| @s1 新用户满额 | `store.remaining_quota`；`test_s1_new_user_full_quota` 断言 = `quota_daily` | ✅ |
| @s2 执行消耗 1 | `store.consume_quota`；`test_s2_consume_one` 断言剩余 -1 | ✅ |
| @s3 超额 429 | `routes_tools` 两处 `consume_quota` 失败 → 429；`test_s3_over_quota_returns_429` 断言 429 + 文案含「配额」 | ✅ |
| @s4 跨日重置 | `_quota_record` 日期 ≠ 今日重建；`test_s4_cross_day_reset` 旧日期记录重置满额 | ✅ |
| @b1 批量按张 | `run_batch` 传 `len(image_ids)`；`test_b1_batch_consumes_n` 断言剩余 -5 | ✅ |
| @b2 零配额边界 | `consume_quota` 不足返回 False；`test_b2_zero_quota_config_blocks_first` 断言配置=0 首调即不可 | ✅ |

**结论：6/6 场景+边界全部有测试覆盖，pytest 全量 63 passed（57 既有 + 6 新增）。0 blocker。**

## security-reviewer 裁决

本 MF 涉及「用量上限 + 外部调用入口拦截」，触发 security-reviewer（A04 滥用防护）。

| 风险面 | 处置 | 结论 |
|---|---|---|
| **滥用（A04 无限调用 GPU）** | `quota_daily` 服务端硬上限；`run_tool`/`run_batch` 命中即 429，不依赖客户端；批量按张精确计费 | ✅ 0 moderate |
| **错误脱敏** | 429 文案固定「今日配额已用尽」，不含内部栈/用户枚举 | ✅ |
| **注入/越权** | 配额仅按 `current_user` 计数，无用户输入拼接；与既有 owner 校验正交 | ✅ |
| **存储依赖** | 复用 `core/store` 内存计数，未引入新存储依赖（后续订阅 MF 再落 PG） | ✅ |

**结论：滥用防护到位，0 moderate。**

## 红线核查（Guardrails）

- ✅ 配额命中即拦截，绝不静默降级或返回 200。
- ✅ 跨日自动重置，无人工干预。
- ✅ 未引入新存储依赖（复用 `core/store`）。
- ✅ 单 PR ≤12 文件（契约 3 + 实现 6：config/store/routes_tools/test/progress + features）。
