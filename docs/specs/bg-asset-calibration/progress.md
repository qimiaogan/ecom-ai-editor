# bg-asset-calibration — 评审裁决（judge + security-reviewer）

> 本 MF 由 orchestrator 派单、specialist 实现、Tester 端到端验证后，judge 与
> security-reviewer 对照 `contract.md` 出具裁决。结论：**0 blocker / 0 moderate**，可 micro-commit。

## judge 裁决（对照 contract）

| 契约条目 | 测试 / 实现落点 | 结论 |
|---|---|---|
| @s1 元信息持久化 | `store.put_asset` 存 `_ASSET_META`；`list_assets` 返回 filename/content_type；`test_s1_asset_meta_persisted` 断言 | ✅ |
| @s2 blend 记录+差异化 | `_background_replace` asset 模式记 `meta.blend` 并回混；`test_s2_blend_recorded_and_changes_output` 断言 blend=0.5 且 result_id 不同 | ✅ |
| @s3 cover 比例 | `pixels.resize_to(bg, img.size, mode="cover")`；`test_s3_cover_auto_for_mismatch` 异比例素材输出=画布 120x90 | ✅ |
| @b1 blend clamp | `blend = max(0,min(1,blend))`；`test_b1_blend_clamp` 断言 2.0→1.0 / -1.0→0.0 | ✅ |
| @b2 默认 blend=1 | 不传 blend 走默认；`test_b2_no_blend_default` 断言 meta.blend==1.0 | ✅ |

**结论：5/5 场景+边界全部有测试覆盖，pytest 全量 79 passed（74 既有 + 5 新增）。0 blocker。**

## security-reviewer 裁决

本 MF 仅扩展既有素材库（元信息 + 纯图混合参数），未新增外部输入面或权限面。

| 风险面 | 处置 | 结论 |
|---|---|---|
| **IDOR（A01）** | 复用既有 owner 校验（`_check_bg_asset` / `asset_owner`），素材模式仍仅本人可用 | ✅ 0 moderate |
| **注入** | blend 仅数值 clamp，元信息（filename/content_type）仅存储展示，无拼接执行 | ✅ |
| **降级纪律** | 素材模式仍不调模型；blend 仅图操作 | ✅ |
| **存储依赖** | 复用 `core/store`（`_ASSET_META` 内存），未引入新依赖 | ✅ |

**结论：无新增风险面，0 moderate。**

## 红线核查（Guardrails）

- ✅ 素材模式绝不静默降级（沿用 bg-asset 红线）。
- ✅ blend 越界 clamp 而非报错（契约「不报错」）。
- ✅ 未引入新存储依赖（复用 `core/store`）。
- ✅ 单 PR ≤12 文件（契约 3 + 实现 5：store/routes_assets/builtin/test/progress + features）。
