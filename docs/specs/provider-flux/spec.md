# provider-flux — Spec

> 七层流水线 mini-feature（P2：接 FLUX Fill / DashScope + 质量成本路由）。
> 用户批准本契约（Gate 1）后，orchestrator 才派 specialist 实现。单 PR ≤12 文件 / <3000 行。

## Problem（问题）
当前 `backend/app/core/config.py:21` `force_mock: bool = True` 硬编码，`effective_provider`
永远返回 `"mock"`，即使设了 `DEFAULT_PROVIDER=flux_fill` 也被无视。真实 provider 代码现状：
- `FluxFillProvider.fill`（`providers/flux_fill.py`）是**错误 scaffold**：把 PNG 原始字节塞进 JSON body，
  且未处理 BFL 异步 `result_url`（仅 `requests.get(resp.json()["result_url"])`，无轮询/重定向）。
- `DashScopeProvider.fill`（`providers/dashscope.py`）直接 `NotImplementedError`，通义万相路径完全空置。
- `registry.get_provider` 已支持 `flux_fill`/`dashscope` 的 lazy import，但无质量/成本路由。

结果：6 个工具全部跑合成图，**无真实 AI 质感**；且缺 Key / 模型 5xx / 超时 时缺乏明确失败边界，
存在「静默降级」风险。

## Goal（目标）
让真实模型（FLUX Fill / 通义万相）可按配置启用，并具备**质量/成本路由**与**明确失败边界**
（绝不静默降级）。保留 mock 作为默认安全档（CI / 离线可跑、可验证）。

## Success criteria（成功标准）
- `FORCE_MOCK` 可由 env 关闭；关闭后 `effective_provider` 尊重 `DEFAULT_PROVIDER`。
- 真实 provider 调用正确（图像 base64 编码 + 处理异步 `result_url`/重定向 + 明确 timeout），
  返回合成结果且产品像素保留（复用 `BaseProvider.validate_product_preserved`，diff≤2）。
- 质量/成本路由：工具 `cost_tier=premium` → `flux_fill`（高质量），`standard` → `dashscope`（降本）；
  路由策略集中在 `app/providers/router.py`，可配。
- 所有失败场景（缺 Key / 模型 5xx / 超时 / 未知 provider）返回**明确错误**，不降级到 mock。
- API Key 仅 env 读取，不进日志 / 响应体。
- 后端 pytest 覆盖 @s1–@s8。

## Decisions（决策）
- **路由层**：新增 `app/providers/router.py`，`resolve_provider(explicit, tool_name)`，
  按工具 `cost_tier` 选 provider；复用 `registry.get_provider`。
- **安全开关**：`FORCE_MOCK` 默认 `True`（CI/离线安全）；生产在 `.env` 设
  `FORCE_MOCK=false` + `DEFAULT_PROVIDER` + `*_API_KEY`。`FORCE_MOCK=true` 下若显式请求真实
  provider，返回**明确错误**（避免静默降级）。
- **FluxFill 修正**：`image`/`mask` 改 base64 放入 JSON；处理 `result_url`（轮询至 ready 或跟随重定向）；
  明确 `timeout`（默认 120s）。
- **DashScope 实现**：按通义万相 inpaint 官方 SDK 形态实现 `fill`（用户后续提供确切端点/鉴权以收口）。
- **接线点**：`app/tools/builtin.py:42,86` 的 `get_provider(p.get("provider"))` 改为
  `resolve_provider(p.get("provider"), tool_name=...)`。

## Out of scope（不在本 MF）
- 前端改动（本 MF 纯后端 provider 层）。
- 真实素材库（P3）、配额/订阅/计费（P4）、撤销重做/会话历史/审计（P5）。
- 多模型并行、结果缓存、批量路由优化（留待后续 MF）。

## Open questions（待确认）
- 通义万相 inpaint 的官方 SDK 形态/端点以用户后续提供为准（本 MF 约定接口，留适配点，先保证调通与边界正确）。
- `cost_tier` 由工具声明（central map in `router.py`），不由请求参数指定。

## Design notes（设计注记）
- 文件预算（≤12）：`config.py` / `providers/router.py`(新) / `registry.py` / `flux_fill.py` /
  `dashscope.py` / `tools/builtin.py` / `tests/test_providers.py` + 本 MF 文档 3 个 = 约 10 个。
- 单图与批量（`run_batch`）共用 `resolve_provider`，批量整批语义（all-or-nothing）不变。
