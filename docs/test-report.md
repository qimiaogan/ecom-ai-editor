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
| 2026-11-30 | sam-segmentation（rembg u2net + SAM 点选接线） | pytest **110 passed**（SAM 专项 13） | `docs/specs/sam-segmentation/progress/sam-segmentation.judge-r2.md` |
| 2026-11-30 | history-persistence（编辑历史落 PG） | pytest **111 passed**（含 `test_s5_history_survives_restart`） | `backend/tests/test_state_persistence.py` |
| 2026-12-01 | whitebg-prompt / point-fallback / SAM 真机 | pytest **135 passed / 1 skipped**；opt-in 真机 **7 passed** | `docs/specs/whitebg-prompt/contract.md`、`docs/evidence/live-sam-real.json` |
| 2026-12-01 | quota-tiers 多档配额（judge/security 闭环） | pytest **135 passed**（多档专项 11 + 尺寸边界 2）、vitest **16 passed** | `docs/specs/quota-tiers/progress/quota-tiers.review.md` |
| 2026-12-01 | 用户确认 7 项任务（白底/真实 provider/安全/图层/compose/历史保留/计费） | pytest **164 passed / 1 skipped**、vitest **27 passed**、`npm run lint` 全绿、CDP 375/768/1440 pass | `docs/specs/billing/progress/billing.review.md`、`docs/evidence/compose-deploy.json` |
| 2026-12-01 | 08/09/10（服务端图层/replace_region+eval/plan→verify） | pytest **179 passed / 1 skipped**、vitest **28 passed**、lint/build 绿、CDP 三断点 pass | `docs/specs/layer-document/progress/{layer-document.review.md,security.md}` |
| 2026-12-01 | 真机 E2E 14 步逐步验证 + 缺陷修复 | pytest **179 passed / 1 skipped**、vitest **31 passed**、lint/build 绿；E2E **pass=true / 14/14 / errors=0** | `docs/evidence/e2e-full-report.json`、`HANDOFF.md` 顶部 |
| 2026-12-01 | agent-browser 直接操作复核 | vitest **32 passed**、tsc/build 绿；发现并修复额度显示不刷新，真机页面/后端同为 987/1000 | `docs/evidence/browser-check-final.png`、`HANDOFF.md` 顶部 |
| 2026-12-01 | 残留失效 token 401 自愈 | vitest **34 passed**、tsc/build 绿；真机注入无效 token 复现 401，修复后工具数 8、错误消失、token 换新 | `docs/evidence/browser-token-fix.png`、`HANDOFF.md` 顶部 |
| 2026-12-01 | 滚动后工具不可见可用性修复 | pytest **179 passed / 1 skipped**、vitest **36 passed**、tsc/build 绿；真机滚动复测导航可达 | `docs/evidence/browser-usability-fix.png`、`HANDOFF.md` 顶部 |
| 2026-12-01 | 按用户设计稿重做工作台 | vitest **45 passed**、tsc/lint/build 绿；1440/768/375 真机无溢出、交互全通 | `docs/evidence/design-1440.png`、`HANDOFF.md` 顶部 |
| 2026-12-01 | 三栏工作台视觉精细化 | pytest **179 passed / 1 skipped**、vitest **47 passed**、tsc/lint/build 绿；1440/768/375 真机点击与截图通过 | `docs/evidence/polish-1440.png`、`HANDOFF.md` 顶部 |
| 2026-12-03 | 上传后无大图修复 + 逐功能真机走通 | pytest **179 passed / 1 skipped**、vitest **51 passed**、tsc/lint/build 绿；BeforeAfterSlider 4 条回归；8 工具/批量/素材/历史/图层/对比滑杆/导出全通，三断点无溢出、console errors 0 | `docs/evidence/detail-01..12-*.png`、`HANDOFF.md` 顶部 |
| 2026-12-03 | 演示模式颜色语义 + Poisson 纯色丢色修复 | pytest **185 passed / 1 skipped**（颜色回归 6 条）；真机「换成红色」出红底、白底场景正确 | `docs/evidence/color-fix-red-result.png`、`color-fix-white-result.png`、`HANDOFF.md` 顶部 |
| 2026-12-03 | 切真实 DashScope + 历史 401 根因修复 | pytest **185 passed / 1 skipped**、vitest **53 passed**、lint/build 绿；真实模型白底换背景出图成功（~50s），首屏历史 50 条无 401 | `docs/evidence/real-dashscope-white-result.png`、`real-boot-no401.png`、`HANDOFF.md` 顶部 |
| 2026-12-03 | 背景素材可见性改进 | vitest **54 passed**、lint/build 绿；素材卡 98×84、选中即见大图预览、素材模式换背景真机成功 | `docs/evidence/asset-preview-selected.png`、`asset-mode-result.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 素材列表跨组件同步 | vitest **56 passed**、lint/build 绿；上传/删除素材后左侧工具下拉同步，真机复测通过 | `docs/evidence/asset-sync-after-upload.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 素材模式去光晕 | pytest **188 passed / 1 skipped**（光晕回归 3 条）；真机背景干净、白紫 halo 消失 | `docs/evidence/asset-halo-fixed.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | P0 企业级基础能力 | pytest **199 passed / 1 skipped**、vitest **63 passed**、lint/build 绿；spec 3 份落盘；纯色/变换/点选/边缘精修真机逐项验证 | `docs/evidence/solid-bg-red.png`、`transform-applied.png`、`point-mode-add.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 专业工作台 UI 重构 | vitest **63 passed**、lint/build 绿；顶栏+画布 811px+语义图层，console 干净 | `docs/evidence/pro-ui-01-empty.png`、`pro-ui-02-final.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 多页面产品化 + 画布工具 | pytest **203 passed / 1 skipped**、vitest **68 passed**、lint/build 绿；主页/登录/创作/工作台逐页真机通过，翻转工具出图正常 | `docs/evidence/multi-01..05-*.png`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 前端 dev 依赖升级（消除 8 个 npm audit 漏洞） | `found 0 vulnerabilities`；vitest **4.1.12** / vite **8.2.6** / router **7.18.7**；vitest **68 passed**、tsc/build 绿（Node 22.22.2 工具链） | `frontend/package.json`、`HANDOFF.md` 顶部 |
| 2026-12-04 | 新增 rotate_90 / upscale 画布工具 | pytest **209 passed / 1 skipped**（画布工具 10 条）、vitest **68 passed**、lint/build 绿；真机旋转/放大均 200、额度正常消耗、图层链可见、console 干净 | `docs/evidence/canvas-tools-0{2,3}-*.png`、`HANDOFF.md` 顶部 |

测试代码：`backend/tests/`（16 个测试文件 + conftest）、`frontend/src/**/*.test.tsx`（5 个文件）、`scripts/test_verify_provider.py`、`scripts/visual_check.test.mjs`（4 例）。逐场景映射见各 `docs/specs/<slug>/progress*`。

## 真机视觉验证（2026-11-30）

- 可复用脚本：`scripts/visual_check.mjs`（PowerShell 包装 `scripts/visual-check.ps1` 自动选 Node ≥22），Chrome CDP、1440×900、全新 profile。
- 断言：`#root` 有子元素、工具数 >0、批量面板存在、控制台/网络错误 0（favicon 404 除外）。
- 结果：`pass=true`、`errors=[]`；header 1440×52、侧栏 300×848、工具区 252×681；截图 `docs/evidence/visual-check-baseline.png`、`docs/evidence/visual-check-p3.png`。
- 历史背景：此前只看 HTTP 200 漏掉 React TDZ 白屏与 401 竞态，两者已修复并加回归锁（见 `docs/evidence/home-verified-20261130.png`）。

## 全链路真机 E2E（2026-12-01，14 步全通）
- 剧本：首屏 → 上传 → 换背景 SSE → 历史选择 → 图层显隐/锁定/透明度 → 改色撤销重做 → AI 局部替换 → 抠图 → 文生图 → 素材库 → 批量 ZIP → 错误态 → 375/768/1440 布局 → 刷新持久化。
- 断言：每步截图、工具数 8、结果/历史/JWT blob 渲染、SSE 进度文本、HTTP/控制台错误闸门。报告 `docs/evidence/e2e-full-report.json`：`pass=true`、14/14 steps、`errors=0`；仅 `ignored_errors=2` 为错误态步骤主动触发的空 prompt 400。
- 本轮抓到并修复的真实缺陷：图层撤销与写回并发 409、素材缩略图 401、结果 blob 提前 revoke 导致 `ERR_FILE_NOT_FOUND`；均先写回归测试再修，详见 `HANDOFF.md`。
- 回归：pytest **179 passed / 1 skipped**、vitest **31 passed**、`npm run lint`、`npm run build` 全绿。

## 浏览器直接操作复核（2026-12-01）
- 工具：`agent-browser` 驱动系统 Chrome（非仅脚本断言），实际操作上传 → 换背景 SSE → 撤销/重做 → 素材上传缩略图 → 批量执行 ZIP。
- 验证：前后对比区、进度文本、导出 PNG、图层导航、素材 blob URL、下载 ZIP 均真实出现；清空控制台后重新加载，`console`/`errors` 无报错。
- 发现并修复：顶部剩余额度不随执行刷新；真机复测单图与批量后页面/后端均一致（987/1000）。截图 `docs/evidence/browser-check-final.png`。

## 三栏工作台视觉精细化（2026-12-01）
- 设计 token 收敛：低饱和渐变背景、面板轻阴影、工具卡 hover/选中态、按钮主次与焦点态、表单聚焦、空状态引导卡片、图层/历史行状态、窄屏侧栏限高。
- 功能补完：批量「添加图片」上传后自动加入选中集；`addRequest` 改为 id 数组支持一次多图；工具表单隐藏重复素材文件选择框。
- 真机验证：1440 首屏、批量添加 `图片（1）`、示例提示词、换背景 SSE、导出启用、额度刷新；768/375 无横向溢出，画布在首屏可见，console/errors 无报错。截图 `docs/evidence/polish-{1440,result,batch-add,768,375}.png`。
- 验证：pytest **179 passed / 1 skipped**、vitest **47 passed**、tsc/lint/build 全绿。

## 用户设计稿工作台（2026-12-01）
- 按用户设计图重构三栏布局：左侧工具控制台（默认换背景、高级参数折叠）、中间工具栏/画布/批量素材标签、右侧图层历史标签。
- 真机操作：上传商品图 → 点击示例提示词 → 换背景 SSE → 画布对比 → 导出启用 → 加入批量计数 → 素材库/历史切换，全部通过；额度随执行刷新。
- 断点：1440 / 768 / 375 均正常，375 `scrollWidth == innerWidth`，console/errors 无报错。截图 `docs/evidence/design-{1440,768,375,result}.png`。
- 验证：vitest **45 passed**、tsc/lint/build 全绿。

## 滚动后工具不可见可用性修复（2026-12-01）
- 用户截图复现：侧栏滚到历史底部后上传/工具离开视野，画布 mock 深色块易被误认为故障。此前视觉验证漏掉“滚动后可达性”。
- 修复：顶栏常驻导航（上传/工具/批量/图层/历史）＋画布三步引导＋`/api/health` 驱动的“演示模式”标识。
- 真机复测：侧栏滚到底后点击“工具/上传”均可带回视野，引导与标识出现，console/errors 无报错；截图 `docs/evidence/browser-usability-fix.png`。
- 验证：pytest **179 passed / 1 skipped**、vitest **36 passed**、tsc/lint/build 全绿。

## 残留失效 token 401 自愈（2026-12-01）
- 复现：agent-browser 中把 `localStorage.token` 改成 `invalid-token` 并刷新，页面真实显示 `工具清单加载失败：401 {"detail":"invalid or missing token"}`。此前“全新 profile”验证漏掉该场景。
- 修复：启动阶段用 `/billing/status` 验活本地 token；401 则清 token 并重登后再挂载各面板，避免子面板带旧凭证请求。
- 真机复测：错误提示 `null`、工具数 8、localStorage 为重新签发 JWT、console/errors 无报错，截图 `docs/evidence/browser-token-fix.png`。套餐变更的旧 token 仍保留“请重新登录”提示语义。

## 真实模型真机验证（2026-11-30，已跑通）

- 配置：`FORCE_MOCK=false`、`PREMIUM_PROVIDER=dashscope`（环境变量覆盖，`.env` 未改），`/health` → `provider=dashscope`。
- 修复1：DashScope provider 从已下线的 `wanx-x-paid` 升级为 `wanx2.1-imageedit` + `description_edit_with_mask`（`wanx2.1-imageedit` 真机返回 task_id 并产出 1080×1080 图）。回归测试 `tests/test_provider_wanx21.py`。
- 修复2：`deai()` 的光照/颗粒回匹配原来作用于整块新背景，把白色素材拉回深色（实测角点 `(42,52,73)`）。现限制在 mask 边缘 8px 过渡带；回归测试 `tests/test_background_fusion_color.py` 先红后绿。
- 真机证据：
  - prompt 模式（深色影棚原图 + 白底提示词）：`docs/evidence/live-draw-bailian*.png`；模型出图成功，但对“纯白底”遵循度不足，仍为深色影棚。
  - 素材模式（纯白背景素材）：`docs/evidence/live-asset-whitebg-fixed.png` 四角 `(255,255,255)`，主体像素保留，但中心矩形内的深色底仍保留（SAM2 未部署）。
  - 笔刷“指哪改哪”：`docs/evidence/live-asset-whitebg-brush.png`；请求体已确认 `strokes` 下发到 `/api/tools/background_replace/run`，白色缺口精确出现在标注位置，控制台 0 错误。
- 结论：**真机跑通真实模型与指哪改哪链路**；达到“电商白底主图全自动”仍差 SAM2 主体分割（当前启发式保留中心矩形，深色底残留），已登记下一轮。

## SAM 主体分割（2026-11-30 晚，`sam-segmentation`）

- 自动选区：rembg 2.0.57 `u2net` 接入 `edits/segment.py`，真机 mask coverage **0.463**、四角 `(255,255,255)`，替代原中心矩形启发式（证据 `docs/evidence/live-sam-whitebg.png`）。
- 点选：`_encode`/`_sam_decode` 按 rembg 真实 `SamSession.predict` 接线重写（`cv2.warpAffine` → 684×1024、`get_input_points` dict prompt、`transform_masks` 还原原图）。
- **真机已验证（2026-12-01）**：本地权重缓存 `sam_vit_b_01ec64.{encoder,decoder}.quant.onnx`（约 112MB）；`RUN_SAM_REAL=1 pytest tests/test_point_fallback.py -q` → **7 passed**；从真机截图裁出商品区域点选，mask coverage 0.8977、背景点 255 / 主体点 0（`docs/evidence/live-sam-real.json`、`live-sam-point-real-mask.png`）。
- 契约/测试：`docs/specs/sam-segmentation/contract.md` @s1–@s4 + @b1–@b9；`tests/test_sam_segmentation.py`（11）+ `tests/test_sam_wiring.py`（1，不 mock rembg 内部函数）+ 点选兜底/真机 7 + 全量 **135 passed / 1 skipped**。
- 测试库隔离：`tests/conftest.py` 改每次运行独立临时 SQLite 并自动清理，消除 `hist_*` 配额跨运行累积导致的假失败。

## 尚未验证 / 已知限制

- SAM 点选真机已验证（2026-12-01，opt-in 门禁 + 证据 JSON）；但深色商品贴深色原底时 u2net 中心残留背景色，真实模型白底成品仍需复测。
- security-reviewer 既有问题（未在本轮范围）：上传大小/MIME 上限、`APP_ENV=dev` 下 DB 故障 fail-open、owner 无记录放行、ValueError 文案回显、MinIO 默认凭证生产护栏；`pip-audit` 未安装，Python 依赖 CVE 未扫。
- 真实模型 FLUX Fill 未实跑（仅 DashScope 实跑）；文生图真实 provider 未接。
- DB 故障降级为内存配额时，多进程各持一份计数；生产建议 fail-closed 或 Redis 原子计数（P5 记录为部署约束）。
- 私有化 compose 部署尚未做真机验收。
- 浏览器点击交互由单测覆盖；CDP 验证覆盖首屏渲染与控制台，不替代人工点击验收。
