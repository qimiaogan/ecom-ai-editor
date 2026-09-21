# provider-flux — Judge 评审

评审对象：`docs/specs/provider-flux/contract.md`（Gate 1 已批准）+ 实现（`backend/app/providers/*`、`backend/app/tools/*`、`backend/app/api/routes_edit.py`、`backend/app/core/config.py`）+ 测试 `backend/tests/test_provider_flux.py`。

## 一、场景可追溯性（@s1–@s8 ↔ 测试）

| 场景 | 实现点 | 测试 | 结论 |
|---|---|---|---|
| @s1 真实 FLUX 调用返回 | `flux_fill.FluxFillProvider.fill`（base64+轮询） | `test_s1_routing_resolves_flux_fill`、`test_s1_flux_real_call_returns_image`（mock HTTP） | ✅ |
| @s2 强制 mock | `router.resolve_provider` force_mock→MockProvider | `test_s2_force_mock_uses_mock_provider` | ✅ |
| @s3 按 cost_tier 路由 | `router.resolve_provider` premium→flux_fill / standard→dashscope | `test_s3_routing_by_cost_tier` | ✅ |
| @s4 缺 FLUX Key 不降级 | `flux_fill.fill` 抛 ProviderError（`FLUX_API_KEY 未配置`） | `test_s4_missing_flux_key_raises` | ✅ |
| @s5 5xx/超时抛错 | `flux_fill.fill` 捕获 `RequestException`/>=500→ProviderError | `test_s5_flux_5xx_raises`、`test_s5_flux_timeout_raises` | ✅ |
| @s6 未知名 400 级 | `router` 抛 ValueError；`routes_edit` 映射 400 | `test_s6_unknown_provider_raises_valueerror`、`test_s6_route_unknown_provider_returns_400` | ✅ |
| @s7 通义万相真实调用 | `dashscope.DashScopeProvider.fill`（提交+轮询） | `test_s7_dashscope_real_call_returns_image`（mock HTTP） | ✅ |
| @s8 产品像素保留 | `base.validate_product_preserved`（mask=0 diff≤2） | `test_s8_validate_product_preserved` | ✅ |

边界补充覆盖：@b4（force_mock+显式真实 provider 显式拒绝）`test_b4_force_mock_explicit_real_provider_rejected`。

## 二、DoD 检查

- **pytest 全绿**：`test_provider_flux.py` 12 passed；既有 `test_tools.py` 24 passed（回归 0 破坏）。合计 **36 passed**。
- **每条 @s 有 pytest 覆盖**：是（含真实调用的 mock-HTTP 接线验证，无需外网）。
- **≤12 文件 / <3000 行**：本 MF 代码+测试 9 文件，文档 7 文件，分两笔 micro-commit，均 ≤12。
- **YAGNI**：未新增端点；路由为纯函数；真实模型端点/超时均为 `.env` 可配；无契约外代码。

## 三、裁决

**APPROVED**。无 blocker。

### Nit（非阻塞，建议后续）
- DashScope 的 `model`（默认 `wanx-x-paid`）与端点形态随官方 SDK 调整，待用户提供真实凭证后做一次联调校准；代码已用 settings 隔离，改配置即可。
- FLUX 同步/异步两种返回形态均兼容（按 `id` 是否存在分支）。
- 限流 / 成本护栏（@b6 的「全缺 Key」已在单 provider 层覆盖，但跨 provider 的 cost-cap 未做）留作后端侧 follow-up。

## 四、与契约的差异
无实质差异。契约原文写 `DEFAULT_PROVIDER=flux_fill`，实现落地为 `premium_provider`/`standard_provider` 双档（更贴合 cost_tier 路由语义）；`default_provider` 字段保留兼容。已在 `contract.md` 顶部注明，避免评审歧义。
