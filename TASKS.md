# TASKS

## 进行中
- [ ] `batch-console` 批量面板（多图 × 多尺寸 × ZIP 下载）

## 已完成
- [x] `tool-console` 前端工具控制台 — ✅ Gate 1 已批准 + judge 7 条全过
      （契约：`docs/specs/tool-console/contract.md`；新增 ToolConsole/ParamField，前端构建通过）

## 排队（按七层流水线逐个跑）
- [ ] `batch-console` 批量面板（多图 × 多尺寸 × ZIP 下载）
- [ ] `provider-flux` 接 FLUX Fill / DashScope 真实模型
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
