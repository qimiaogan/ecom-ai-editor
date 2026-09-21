# text-to-image — Spec
2026-09-21

## Problem
当前 6 工具全是「图进图出」的编辑类，**缺文生图能力**——无法按文本直接生成商品主图/营销图，对标 ai-picture-editor 的能力缺口。

## Goal
新增 `text_to_image`（generate 类）工具：按 prompt 生成图像，无需源图；默认 mock 离线可跑，真实模型经 provider 路由接入。

## Success criteria (verifiable)
- 文生图返回结果图，`meta.mode == "generate"`
- 无需 `image_id` 即可生成
- 不同 prompt 产生不同结果（确定性）；同 prompt+seed 可复现
- 不传 prompt 用默认 prompt 仍成功
- 生成类工具同样消耗配额（超额 429）

## Decisions
- Provider 抽象新增 `generate(req)`；`BaseProvider` 默认抛 `ProviderError`（真实 provider 未实现时显式失败，绝不静默降级）
- MockProvider 实现 `generate`（prompt 派生稳定底色，确定性可验证）
- 路由层：generate 类工具 `image_id` 可选、跳过 `_load`
- `force_mock=true` 默认下走 MockProvider；真实文生图 provider 后续接入

## Out of scope
- 真实文生图 provider（flux-dev / 通义万相文生图）接入与 Key 配置
- 前端「无图运行」UI 适配（工具已通过 `/api/tools` describe 自动暴露，UI 微调为后续小任务）

## Design notes
- Strategy 模式：复用 Provider 抽象（`generate` 与 `fill` 并列），真实/模拟一行切换
