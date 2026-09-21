# provider-flux — Contract

> 状态：**DONE**（Gate 1 批准 → specialist 实现 → judge APPROVED → security APPROVED → 已 commit 到 master）。
> 用户批准本契约（Gate 1）后，orchestrator 才派 specialist 实现。每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。
> 边界情况为一等公民：以下 @b1–@b7 必须全部有测试与明确错误码。

## 核心场景（@s1..@s8，每条须有 pytest）

- @s1 Given `FORCE_MOCK=false` 且 `DEFAULT_PROVIDER=flux_fill` 且已配 `FLUX_API_KEY`，When 工具触发 `fill`，Then 实际调用真实 FLUX 接口并返回合成结果（产品区保留）。
- @s2 Given `FORCE_MOCK=true`，When 任意工具触发 `fill`，Then 走 `MockProvider`，不触碰真实 API。
- @s3 Given 工具 `cost_tier=premium`，When 路由解析（无显式 provider），Then 选 `flux_fill`；`cost_tier=standard`，Then 选 `dashscope`。
- @s4 Given 缺 `FLUX_API_KEY` 且选中 `flux_fill`，When `fill`，Then 抛明确错误（message 含 `FLUX_API_KEY 未配置`），**不静默降级**到 mock。
- @s5 Given 模型返回 5xx / 超时（>timeout），When `fill`，Then 抛错，由 edit 任务映射为 SSE `error` 事件，不返回半成品。
- @s6 Given 未知 provider 名，When `resolve_provider` / `get_provider`，Then 抛错（400 级），不静默默认 mock。
- @s7 Given 已配 `DASHSCOPE_API_KEY`，When 走 `dashscope` 路由且触发 `fill`，Then 调用通义万相 inpaint 返回结果。
- @s8 Given mock 与真实结果，When `validate_product_preserved`，Then `mask=0` 区与原图 `diff ≤ 2`（产品不变）。

## 边界情况（@b1..@b7）

- @b1 缺 `FLUX_API_KEY` 且选中 `flux_fill` → 明确 5xx + message，绝不降级 mock。
- @b2 缺 `DASHSCOPE_API_KEY` 且选中 `dashscope` → 同上。
- @b3 模型 5xx / 超时(>timeout) → 抛错，上层映射 error 事件，不返回半成品。
- @b4 `FORCE_MOCK=true` → 强制 mock；若此时显式请求真实 provider → 返回明确错误（避免静默降级）。
- @b5 未知 provider 名 → 400 级错误，不静默默认。
- @b6 `FORCE_MOCK=false` 且所选 provider 全缺 Key（无可用真实 provider）→ 明确错误，不静默 mock。
- @b7 API Key 仅 env 读取，绝不写入日志 / 响应体（安全边界）。

## 跨 MF 约束
- 原图存 MinIO，object key 校验防遍历；结果图与用户同归属（ownership/IDOR 检查归 security-reviewer 跟踪，本 MF 不重复）。
- 错误响应不含 Key / 内部栈（@b7）。
- 单 PR ≤12 文件；契约外代码一律 prune；每条 @s 场景必须有测试。
