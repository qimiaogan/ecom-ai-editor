# real-provider-verification — 契约（Gate 1 已批准）

批准依据：用户 2026-11-30「按 process 进行研发 + 按 AGENTS 文档来 + 必须做视觉验证」，对 P1 阶段整体授权。

## 目标
在没有模型 Key 的环境里，交付**可复现的真实模型接入验证路径**，并确保启用真实 provider 时的失败语义不回退 mock。

## 场景
- @s1 读取 `backend/.env`，仅输出 `FORCE_MOCK` 与 Key 是否存在（脱敏，绝不打印值）。
- @s2 `FORCE_MOCK=true` 时 `/health` 返回 `provider=mock`，mock 边界测试通过。
- @s3 `FORCE_MOCK=true` + 显式请求真实 provider → `ProviderError`，不静默降级。
- @s4 有 Key 且 `FORCE_MOCK=false` 才允许实跑 FLUX / DashScope；本环境无 Key，状态标为 **NOT RUN**，不得声称已验证。

## 边界
- @b1 缺 Key：脚本显式提示并退出非 0，不发起任何网络调用。
- @b2 不落盘任何密钥；脚本输出只含布尔值。
- @b3 不修改业务代码；本 mini-feature 仅交付验证脚本与文档。
