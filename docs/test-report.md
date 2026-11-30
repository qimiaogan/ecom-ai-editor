# 测试与验收记录

更新时间：2026-11-30

> 本文件汇总散落在 `HANDOFF.md`、`PROJECT_STATE.md`、`.workbuddy/memory/` 与 `docs/specs/*/progress/` 的测试记录。原文保留，不覆盖历史口径。

## 测试演进汇总

| 时间 | 范围 | 结果 | 记录位置 |
|---|---|---|---|
| 2026-09-20 | 工具层 + 换背景契约 | pytest 13 / 24 passed | `README.md`、`TASKS.md` |
| 2026-09-21 | provider-flux | pytest 36 passed，judge APPROVED，security 0 moderate | `.workbuddy/memory/2026-09-21.md:7` |
| 2026-09-21 | frontend-vitest-base | vitest 3 passed | `.workbuddy/memory/2026-09-21.md:23-25` |
| 2026-09-21 | bg-asset-library | pytest 57 passed | `.workbuddy/memory/2026-09-21.md:38` |
| 2026-09-21 | 4 个 MF 收尾 | pytest **79 passed**，7 工具 | `PROJECT_STATE.md:11`、`HANDOFF.md` |
| 2026-11-30 | 白屏 TDZ + 鉴权竞态修复 | pytest 79 / vitest 5，commit `b4fc4cf` | `HANDOFF.md` 顶部 |
| 2026-11-30 | P1 provider 就绪脚本 | scripts pytest **4 passed** | `docs/specs/real-provider-verification/progress.md` |
| 2026-11-30 | P2 状态落 PG | pytest **86 passed**（含 7 例持久化） | `docs/specs/pg-state-persistence/progress.md` |
| 2026-11-30 | P3 前端适配 | vitest **15 passed**，build 22 modules | `docs/specs/frontend-adaptation/progress.md` |
| 2026-11-30 | judge/security 整改（IDOR / SSE 配额 / 真并发） | pytest **90 passed**，vitest **15 passed** | `backend/tests/test_export_authz.py`、`test_edit_quota.py`、`test_state_persistence.py` |

测试代码：`backend/tests/`（12 个测试文件 + conftest）、`frontend/src/**/*.test.tsx`（5 个文件）、`scripts/test_verify_provider.py`、`scripts/visual_check.test.mjs`（4 例）。逐场景映射见各 `docs/specs/<slug>/progress*`。

## 真机视觉验证（2026-11-30）

- 可复用脚本：`scripts/visual_check.mjs`（PowerShell 包装 `scripts/visual-check.ps1` 自动选 Node ≥22），Chrome CDP、1440×900、全新 profile。
- 断言：`#root` 有子元素、工具数 >0、批量面板存在、控制台/网络错误 0（favicon 404 除外）。
- 结果：`pass=true`、`errors=[]`；header 1440×52、侧栏 300×848、工具区 252×681；截图 `docs/evidence/visual-check-baseline.png`、`docs/evidence/visual-check-p3.png`。
- 历史背景：此前只看 HTTP 200 漏掉 React TDZ 白屏与 401 竞态，两者已修复并加回归锁（见 `docs/evidence/home-verified-20261130.png`）。

## 尚未验证 / 已知限制

- 真实模型（FLUX Fill / DashScope）未实跑：需 `FORCE_MOCK=false` + API Key；文生图真实 provider 未接。
- DB 故障降级为内存配额时，多进程各持一份计数；生产建议 fail-closed 或 Redis 原子计数（P5 记录为部署约束）。
- 私有化 compose 部署尚未做真机验收。
- 浏览器点击交互由单测覆盖；CDP 验证覆盖首屏渲染与控制台，不替代人工点击验收。
