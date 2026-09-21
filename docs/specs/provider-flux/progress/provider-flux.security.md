# provider-flux — Security Reviewer

针对 `backend/app/providers/*`、`backend/app/core/config.py`、`backend/app/api/routes_edit.py` 的安全审查。结论参照 contract.md 的 @b1–@b7。

## 发现

**0 critical · 0 serious · 0 moderate（本 MF 内）· 0 dependency CVE**

### @b7 — API Key 仅 env，绝不入日志/响应
- Key 仅经 `get_settings()` 从环境变量读取（`config.py` 的 `flux_api_key`/`dashscope_api_key`，`env_file=".env"`）。
- 全仓无任何 `logger` / `print` 输出 Key；`ProviderError` 文案只含缺失 Key 的**名称**（`FLUX_API_KEY 未配置`），不含 Key 值。
- 路由层 `routes_edit.py` 将异常 `str(e)` 回显到 HTTP body：`str(e)` 来自 ProviderError/ValueError，内容均为「未配置 / 模型 5xx / 任务失败 / 未知 provider」等安全文案，无 Key 泄漏。
- `.env` 已被 `.gitignore` 跟踪排除（不在版本库），Key 不入仓。

### @b1 / @b2 — 缺 Key 显式报错，不降级
- `flux_fill.fill` / `dashscope.fill` 在 Key 为空时立即抛 `ProviderError`，绝不错 fallback 到 mock。由 `test_s4` 覆盖。

### @b3 — 5xx / 超时抛错，不返回半成品
- `fill` 先判 `status_code >= 500` 抛 ProviderError；网络异常 `requests.RequestException` 包成 ProviderError；绝不返回部分图。由 `test_s5_*` 覆盖。

### @b4 — force_mock 下显式真实 provider 被拒
- `router.resolve_provider`：force_mock=true 且 explicit ∈ {flux_fill,dashscope} → 抛 ProviderError「FORCE_MOCK=true 时禁用真实 provider…」。避免静默降级（也避免误把生产模型当 mock 跑）。由 `test_b4_*` 覆盖。

### @b5 — 未知名 → 400 级
- `router` 抛 `ValueError(未知 provider)`；`routes_edit` 映射 `HTTP 400`。由 `test_s6_*` 覆盖。

### @b6 — 全缺 Key（无可用真实 provider）
- force_mock=false 时，按 cost_tier 选中的 provider 若缺 Key → ProviderError（@b1/@b2 已覆盖）；不存在「偷偷用 mock」分支。

## 后续建议（非本 MF，记待办）
- **限流 / 成本护栏**：真实模型按次计费，建议在 `router` 或网关层加 per-user 速率限制与月度 cost-cap，防止滥用（A04）。
- **所有权/IDOR**：本 MF 未触及图像存储与批量端点，沿用 HANDOFF ⑥ 的 3 项后端 moderate 待办（所有权校验 / 通用错误 / 批量限流）。
- **密钥轮换**：建议支持密钥经 Secret 管理（如 Vault）注入，而非明文 `.env`；属部署侧改进。

## 结论
本 MF 安全边界全部达成，无回退、无泄漏面扩大。**APPROVED**。
