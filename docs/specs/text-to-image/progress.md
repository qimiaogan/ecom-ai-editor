# text-to-image — 评审裁决（judge + security-reviewer）

> 本 MF 由 orchestrator 派单、specialist 实现、Tester 端到端验证后，judge 与
> security-reviewer 对照 `contract.md` 出具裁决。结论：**0 blocker / 0 moderate**，可 micro-commit。

## judge 裁决（对照 contract）

| 契约条目 | 测试 / 实现落点 | 结论 |
|---|---|---|
| @s1 文生图返回结果 | `builtin._text_to_image` 调 `provider.generate`；`test_s1_generate_returns_result` 断言 meta.mode=="generate" | ✅ |
| @s2 无需 image_id | `routes_tools.run_tool` generate 类跳过 `_load`；`test_s2_no_image_id_required` 不传 image_id 仍 200 | ✅ |
| @s3 不同 prompt 差异化 | mock.generate 由 prompt 派生底色；`test_s3_prompt_deterministic` 两次 result_id 不同 + 同 seed 稳定 | ✅ |
| @b1 默认 prompt | `_text_to_image` `or "电商产品主图…"`；`test_b1_default_prompt_ok` 不传 prompt 仍 200 | ✅ |
| @b2 配额生效 | `run_tool` 对 generate 仍 `consume_quota`；`test_b2_quota_applies_to_generate` 配额=1 第 2 次 429 | ✅ |

**结论：5/5 场景+边界全部有测试覆盖，pytest 全量 74 passed（69 既有 + 5 新增）。0 blocker。**

## security-reviewer 裁决

本 MF 涉及「新增外部输入 prompt 的工具 + 调用 Provider 生成」，触发 security-reviewer（外部输入 / 滥用）。

| 风险面 | 处置 | 结论 |
|---|---|---|
| **Prompt 注入 / 注入** | prompt 仅作为字符串透传给 Provider 生成接口，本服务不拼接 SQL/命令/路径；无注入 sink | ✅ 0 moderate |
| **滥用（A04）** | generate 类同样走 `consume_quota`（@b2），超额 429；不绕过配额 | ✅ |
| **错误脱敏** | Provider 失败由 `ProviderError` 上层映射，不回显内部栈 | ✅ |
| **降级纪律** | `BaseProvider.generate` 默认抛 `ProviderError`（真实 provider 未实现时显式失败，绝不静默降级） | ✅ |
| **存储依赖** | 复用既有 Provider/store，未引入新依赖 | ✅ |

**结论：外部输入与滥用防护到位，0 moderate。**

## 红线核查（Guardrails）

- ✅ 文生图不静默降级：mock 确定性返回；真实 provider 未实现时显式 ProviderError。
- ✅ 无需源图（generate 类，`image_id` 可选）。
- ✅ 仍受配额约束（@b2）。
- ✅ 未引入新存储/模型依赖（复用 Provider 抽象）。
- ✅ 单 PR ≤12 文件（契约 3 + 实现 6：base/mock/builtin/routes_tools/test/progress + features）。
