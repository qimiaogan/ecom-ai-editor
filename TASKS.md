# TASKS

## 进行中（七层流水线）
- 无（provider-flux 已交付，已 commit 到 master；push 由用户执行）

## 已完成
- [x] `tool-console` 前端工具控制台 — ✅ Gate 1 已批准 + judge 7 条全过
      （契约：`docs/specs/tool-console/contract.md`；新增 ToolConsole/ParamField，前端构建通过）
- [x] `batch-console` 批量面板 — ✅ Gate 1 已批准 + judge 16 条（@s1–@s7 + @b1–@b9）全过
      （契约：`docs/specs/batch-console/contract.md`；新增 BatchConsole，复用 `POST /api/batches`，纯前端）
- [x] `provider-flux` 接真实模型 — ✅ Gate 1 已批准 + judge @s1–@s8 + @b1–@b7 全过 + security 0 moderate
      （契约：`docs/specs/provider-flux/contract.md`；新增 router，修正 flux_fill，实现 dashscope，按 cost_tier 路由；默认仍 `FORCE_MOCK=true`）

## 排队（按七层流水线逐个跑，一次一个）
- [ ] 真实背景素材库 + 去痕效果调优（provider-flux 已接模型，效果待真图校准）
- [ ] 前端补 vitest 基座 + 批量守卫单测
- [ ] 后端安全加固（批量所有权校验 / 限流 / 通用错误，见 HANDOFF ⑥）
- [ ] 真实背景素材库 + 去痕效果调优
- [ ] 配额 / 订阅 / 计费
- [ ] 撤销重做、会话历史、审计
- [ ] 私有化部署脚本 + 文档补全

## 已完成
- [x] 七层 Agent 框架移植（Python/React-Konva）
- [x] ADR：ui-stack、workflow-modes
- [x] 后端工具层：`edits/`（pixels/mask/segment/fusion）、`tools/`（6 工具）、`ratios.py`
- [x] Agent 编排 `agent/graph.py`（自然语言 → 工具序列）
- [x] 接口 `api/routes_tools.py`（工具清单 / 单图执行 / 批量 ZIP）
- [x] 后端测试 24 项全绿
- [x] 中间件接入公共栈 D:\infra（PG / Redis / MinIO）
- [x] 研发流程文档 `docs/01-workflow.md`

## 规则
- 一次一个 mini-feature；未批准契约不开工
- 单 PR ≤12 文件 / <3000 行
- 每条 `@s` 场景必须有验证
