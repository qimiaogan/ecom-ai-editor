# TASKS

## 进行中（七层流水线）
- 无（P0–P5 已完成；本轮 whitebg-prompt / point-fallback / SAM 真机 / quota-tiers 已完成待提交）

## 已完成（2026-11-30 process 批次）
- [x] `P0 补齐` — 汇总 `docs/test-report.md`、归档真机截图、刷新 README 现状与文档索引
- [x] `P1 real-provider-verification` — 脱敏就绪脚本 + 边界测试；无 Key 标 NOT RUN，不声称实跑
- [x] `P2 pg-state-persistence` — owner/quota/asset_meta 落 PG；真并发测试 + `FOR UPDATE` 静态守卫 + 进程锁；judge/security 整改完成
- [x] `P3 frontend-adaptation` — 文生图无图 UI、历史面板、素材元信息、SSE 四步进度、结果图 JWT blob URL
- [x] `安全整改` — 导出端点 IDOR 404、换背景同步/SSE 配额与审计、prod fail-closed、默认密钥拒绝、CORS 可配
- [x] `P5 私有化部署` — compose 资源上限与必填密钥、部署脚本、架构/部署文档、可复用真机视觉验证脚本
- [x] 初代 10 个 mini-feature（tool-console / batch-console / provider-flux / security-hardening / vitest-base / bg-asset-library / usage-quota / session-history / text-to-image / bg-asset-calibration）
- [x] `sam-segmentation` — rembg u2net 自动主体分割替代中心矩形；SAM 点选按 rembg 2.0.57 真实 API（`cv2.warpAffine`/dict prompt/`transform_masks`）接线；失败缓存防下载 DoS；`matting_provider` 白名单；judge r2 闭环 B1–B4（详见 `docs/specs/sam-segmentation/progress/sam-segmentation.judge-r2.md`）
- [x] `测试库隔离` — `tests/conftest.py` 改为每次运行独立临时 SQLite（跑完即删），修掉 `hist_*` 配额跨运行累积导致的 `test_b1_limit_truncates` 假失败
- [x] `history-persistence` — 编辑历史写穿 `edit_history` 表（ts/tool/image_id/result_id/meta JSON），启动按 id 升序回放并截断每人 200 条；DB 故障降级内存；测试 `test_s5_history_survives_restart`（先红后绿）
- [x] `whitebg-prompt` — 白底意图/默认白底 prompt 加强约束（纯白 #FFFFFF、无阴影、主体原像素保留）+ 负面词合并；非白底原样透传（`docs/specs/whitebg-prompt/contract.md`）
- [x] `point-fallback` — SAM 不可用时按点种子走 GrabCut（仅前景自动补背景种子），SAM/GrabCut 共用「最后一个点」极性；已修复 `_corner_points` 对 numpy 数组画圆的旧崩溃
- [x] `SAM 点选真机` — 本地已缓存 `sam_quant` 权重（约 112MB），opt-in 门禁 `RUN_SAM_REAL=1 pytest tests/test_point_fallback.py -q` **7 passed**；真机 mask coverage 0.8977、背景点 255/主体点 0（`docs/evidence/live-sam-real.json`）
- [x] `quota-tiers` — free/pro/max 多档配额：服务端 `USER_PLANS` 覆盖 JWT claim、高水位防切档清零、GET /usage 纯读、单图/批量/SSE 全链路计量；judge/security 整改见 `docs/specs/quota-tiers/progress/quota-tiers.review.md`

## 排队（下一轮）
- [ ] 真实模型端到端调参（白底 prompt 已加强，仍需真机复测 DashScope/FLUX 输出；FLUX Fill 未跑；文生图真实 provider 未接）
- [ ] 图层系统 / 撤销重做（参照项目有，本产品未做）
- [ ] 安全follow-up（security-reviewer 本轮发现，既有问题）：上传大小/MIME/像素上限、默认 `APP_ENV=dev` 下 fail-open、owner 无记录放行、SSE 之外的 ValueError 文案回显、MinIO 默认凭证生产护栏、`pip-audit` 依赖扫描
- [ ] 自动白底主图真实模型复测：u2net 深色贴深色仍中心残留；prompt 强化 + SAM 点选兜底已就位，需真机再验一次成品图
- [ ] compose 真机部署验收（本轮只验证 compose 配置与本机 dev 服务）
- [ ] owner 严格模式与旧数据回填（`_OWNERS` 未记录时仍放行；历史 owner 缺行需回填）
- [ ] 编辑历史保留策略（`edit_history` 目前全量保留，无 TTL/归档）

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
