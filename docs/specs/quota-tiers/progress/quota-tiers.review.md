# quota-tiers 评审闭环（judge + security-reviewer）

本文件记录本轮两轮只读评审的 blocker 与处置，便于下次会话追溯。

## judge CHANGES REQUESTED → 已处置

| # | 问题 | 处置 |
|---|---|---|
| B1 | 真机证据无引用/opt-in 测试默认跳过 | 实跑 `RUN_SAM_REAL=1 pytest tests/test_point_fallback.py -q` → 7 passed；生成 `docs/evidence/live-sam-real.json`（含命令、权重文件名、coverage、种子断言）+ mask PNG；TASKS/HANDOFF/test-report 同步，撤回「真机未验证」旧结论 |
| B2 | GrabCut 仅前景种子会抛 cv2 断言并退回圆形 | `_grabcut_point_mask` 自动补背景种子（最远角）/中心前景种子，越界点忽略；回归 `test_grabcut_only_foreground_seed_does_not_crash`、`test_grabcut_multiple_and_out_of_bounds_foreground` |
| B3 | 默认「白色摄影棚背景」未增强 | `_WHITE_HINTS` 加 `白色摄影棚/white studio`；回归 `test_default_white_studio_prompt_is_enhanced` |
| B4 | 极性规则未入契约且三路分叉 | 抽 `_apply_point_polarity`，SAM/GrabCut 共用「最后一个点」规则；`sam-segmentation/contract.md` @b8/@b9 + Design notes 已更新；corner 强制模式保留旧语义（@s3） |
| B5 | 多档生产不可达（无发卡路径） | 新增服务端 `USER_PLANS` 订阅配置，`get_current_plan` 以服务端分配覆盖 JWT claim；未分配用户回落免费；@s6 测试锁定 |
| B6 | 流程缺口 | 补 `whitebg-prompt/contract.md`、`quota-tiers/contract.md`；security-reviewer 本轮已执行（见下）；提交按三个 mini-feature 拆分，每笔 ≤12 文件 |

## security-reviewer findings → 已处置 / 已登记

- **S1 严重（切档清零 + GET 有副作用）**：`remaining_quota` 改纯读；DB/内存均记录**高水位**，仅升级可重置，降级保留用量，切回不重置。测试 `test_b3_downgrade_keeps_count_and_no_reset_oscillation`、`test_b4_usage_endpoint_is_read_only`。
- **S2 严重（默认密钥伪造 plan）**：配置 `USER_PLANS` 后忽略 token 自述；生产 `APP_ENV=prod` 仍强制 `SECRET_KEY`。默认 dev 密钥属既有演示设定，已登记 TASKS.md 待办（非本轮范围）。
- **S3 严重（文生图无尺寸上限）**：builtin + 单图/批量路由三处边界校验，400 拒绝；`test_generate_limits.py` 2 例。
- **M8 SSE 先扣费后鉴权**：`_load` 移到请求线程、扣费之前；`test_stream_does_not_charge_for_unauthorized_image` 锁定。
- M4 上传大小/类型限制、M5 `app_env` 默认值 fail-open、M6 owner 宽松放行、M7 错误文案回显、M9 MinIO 默认凭证：均为既有问题，已登记 TASKS.md 下一轮，不在本轮外科手术范围内。
- 依赖 CVE：`npm audit` 0；`pip-audit` 未安装，无法验证 Python 依赖（如实标注，不臆断）。

## 最终验证

- 后端 `pytest -q`：135 passed / 1 skipped（SAM opt-in 单独实跑 7 passed）
- 前端 `npm test -- --run`：16 passed；`npm run build` 通过
- `ruff` 未安装（既有环境限制），手工扫描本轮新增 Python 行均 ≤100 字符
