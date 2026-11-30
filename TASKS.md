# TASKS

## 进行中（七层流水线）
- 无（P0–P5 已完成；真实模型 DashScope 已真机跑通；本轮接口/融合修复待提交）

## 已完成（2026-11-30 process 批次）
- [x] `P0 补齐` — 汇总 `docs/test-report.md`、归档真机截图、刷新 README 现状与文档索引
- [x] `P1 real-provider-verification` — 脱敏就绪脚本 + 边界测试；无 Key 标 NOT RUN，不声称实跑
- [x] `P2 pg-state-persistence` — owner/quota/asset_meta 落 PG；真并发测试 + `FOR UPDATE` 静态守卫 + 进程锁；judge/security 整改完成
- [x] `P3 frontend-adaptation` — 文生图无图 UI、历史面板、素材元信息、SSE 四步进度、结果图 JWT blob URL
- [x] `安全整改` — 导出端点 IDOR 404、换背景同步/SSE 配额与审计、prod fail-closed、默认密钥拒绝、CORS 可配
- [x] `P5 私有化部署` — compose 资源上限与必填密钥、部署脚本、架构/部署文档、可复用真机视觉验证脚本
- [x] 初代 10 个 mini-feature（tool-console / batch-console / provider-flux / security-hardening / vitest-base / bg-asset-library / usage-quota / session-history / text-to-image / bg-asset-calibration）

## 排队（下一轮）
- [ ] **SAM2 主体分割接入**（当前自动选区是中心矩形启发式，深色原底残留，达不到全自动白底主图；真机证据 `docs/evidence/live-asset-whitebg-fixed.png`）
- [ ] 真实模型端到端调参（DashScope 已跑通但 prompt 遵循白底不足；FLUX Fill 未跑；文生图真实 provider 未接）
- [ ] 订阅计费套餐（多档 quota_daily）
- [ ] 图层系统 / 撤销重做（参照项目有，本产品未做）
- [ ] compose 真机部署验收（本轮只验证 compose 配置与本机 dev 服务）
- [ ] 编辑历史落 PG（当前仍进程内存）；owner 严格模式与旧数据回填

## 已完成（早期骨架）
- [x] 七层 Agent 框架移植（Python/React-Konva）
- [x] ADR：ui-stack、workflow-modes
- [x] 后端工具层 `edits/`、`tools/`、`ratios.py`；Agent 编排 `agent/graph.py`
- [x] 接口 `routes_tools.py`（工具清单 / 单图 / 批量 ZIP）
- [x] 中间件接入公共栈 D:\infra（PG / Redis / MinIO）

## 规则
- 一次一个 mini-feature；未批准契约不开工
- 单 commit ≤12 文件；每条 `@s` 场景必须有验证
- UI 改动必须做真机视觉验证（`scripts/visual_check.mjs`），不许只看 HTTP 200
