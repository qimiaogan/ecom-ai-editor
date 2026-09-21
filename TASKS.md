# TASKS

## 进行中（七层流水线）
- 无（本轮 4 个 MF 已全部交付并 commit；push 已授权，由本会话直接推送）

## 已完成
- [x] `tool-console` 前端工具控制台 — ✅ Gate 1 已批准 + judge 7 条全过
      （契约：`docs/specs/tool-console/contract.md`；新增 ToolConsole/ParamField，前端构建通过）
- [x] `batch-console` 批量面板 — ✅ Gate 1 已批准 + judge 16 条（@s1–@s7 + @b1–@b9）全过
      （契约：`docs/specs/batch-console/contract.md`；新增 BatchConsole，复用 `POST /api/batches`，纯前端）
- [x] `provider-flux` 接真实模型 — ✅ Gate 1 已批准 + judge @s1–@s8 + @b1–@b7 全过 + security 0 moderate
      （契约：`docs/specs/provider-flux/contract.md`；新增 router，修正 flux_fill，实现 dashscope，按 cost_tier 路由；默认仍 `FORCE_MOCK=true`）
- [x] `backend-security-hardening` 安全加固 — ✅ 模式 B 全自治 + judge 0 blocker + security 0 moderate
      （契约：HANDOFF ⑥ 三 moderate；M1 所有权 / M2 错误脱敏 / M3 批量与 ZIP 上限；44 测试全绿）
- [x] `frontend-vitest-base` 前端单测基座 — ✅ Gate 1 已批准 + judge @s1–@s4 + @b1–@b3 全过 + security 0 issue
      （契约：`docs/specs/frontend-vitest-base/contract.md`；加 vitest + BatchConsole 守卫单测，`npm test` 实跑 3 passed）
- [x] `bg-asset-library` 背景素材库 — ✅ Gate 1 已批准 + judge 0 blocker + security 0 moderate
      （契约：`docs/specs/bg-asset-library/contract.md`；新增素材上传/列举/删除端点 + `background_replace` 双模式 + owner 隔离；pytest 57 passed）
- [x] `usage-quota` 配额基座 — ✅ 全自治（Gate 授权跳过）+ judge 0 blocker + security 0 moderate
      （契约：`docs/specs/usage-quota/contract.md`；store 日配额计数 + run_tool/run_batch 超额 429；pytest 6 passed）
- [x] `session-history-audit` 历史审计 — ✅ 全自治 + judge 0 blocker + security 0 moderate
      （契约：`docs/specs/session-history-audit/contract.md`；编辑历史记录 + 结果检索 owner 隔离 + 撤销重做基线；pytest 6 passed）
- [x] `text-to-image` 文生图 — ✅ 全自治 + judge 0 blocker + security 0 moderate
      （契约：`docs/specs/text-to-image/contract.md`；Provider.generate 抽象 + text_to_image 工具（免 image_id）；pytest 5 passed）
- [x] `bg-asset-calibration` 素材校准 — ✅ 全自治 + judge 0 blocker + security 0 moderate
      （契约：`docs/specs/bg-asset-calibration/contract.md`；素材元信息持久化 + 素材模式 blend 校准 + cover 固化；pytest 5 passed）

## 排队（按七层流水线逐个跑，一次一个）
- [ ] 真实模型接入验证（FORCE_MOCK=false + 配 Key 实跑）
- [ ] 配额落库（PG）+ 订阅/计费套餐
- [ ] 前端适配：文生图无图 UI + 历史面板 + 素材元信息展示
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
