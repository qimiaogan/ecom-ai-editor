# 契约：TASKS 29~39 合并批次（2026-12-04）

合并理由：11 项来自同一份缺口盘点、同一轮实现，按 mini-feature 合并为一份契约做 traceability；每项保留独立 `@s`/`@b` 编号与测试映射。

## 29 react-konva 文档画布
- @29-s1 上传/结果图由 `KonvaDocumentCanvas` 的 Stage/Layer/Image 真实渲染，DOM img 仅作无 Canvas 降级与既有 data-testid。
- @29-s2 结果层独立应用 x/y/scale/rotation；对比裁剪覆盖在结果层之上。
- @29-s3 点选走 Konva Stage 指针路径，坐标按视图 zoom 换算回原图像素；右键=背景点，左键=前景点。
- @29-b1 jsdom 用 test-setup 的 Stage 替身模拟 `getPointerPosition`，真实渲染由 Chrome CDP 验证。
- 验证：`BeforeAfterSlider.test.tsx @k1-@k5/@t1-@t2`（@k4 左键+缩放换算、@k5 右键背景点）、`scripts/visual_check.mjs`（1440/768/375 三断点）。

## 30 outpaint
- @30-s1 `direction=left|right|top|bottom|all` + `ratio` 0~2 扩展画布；原图像素严格保留在偏移位置。
- @30-s2 扩展区 mask=255 交给 provider.fill；mock 档按 prompt 语义色填充，真模型档由 provider 决定。
- @30-b1 非法 ratio/direction 显式 ValueError（路由→502，由边界层统一处理）。
- 验证：`test_advanced_tools.py::test_outpaint_*`；HTTP smoke 200。

## 31 upscale_pro
- @31-s1 快捷 `upscale` 保持 queued=False 本地 Lanczos；`upscale_pro` 走 provider.upscale（queued/premium）。
- @31-s2 scale clamp 1~4 防像素爆炸；真模型路径在目标尺寸上以全图 mask 调 fill。
- **已知限制**：当前 provider 未提供专用超分端点，`BaseProvider.upscale` 是"目标尺寸 Lanczos + 全图 fill 重绘"，会改变主体原像素；不是像素级 SR 模型。需在 provider 提供专用超分 API 后替换，不声称已解决原像素保留。
- 验证：`test_upscale_pro_*`、`test_dashscope_upscale_calls_fill_at_target_size`；HTTP smoke 200（mock 档）。

## 32 layer_split
- @32-s1 输出主体透明层（RGBA）与背景重建层，主体 mask 外背景像素严格保留。
- @32-s2 多输出经 `ToolResult.assets` 由路由持久化，结果 id 写回 meta 与 LayerDocument。
- 验证：`test_layer_split_*`（含 API 落库）；HTTP smoke 两层 id 返回。真机图层面板两层同时可见未单独截图（限制）。

## 33 brush
- @33-s1 连续折线 + 圆帽光栅化，`radius` 1~64 真正控制笔画宽度；非法颜色拒绝。
- @33-s2 `erase=true` 输出 RGBA，笔画区 alpha=0；非擦除保持 RGB。
- 验证：`test_brush_*`（含 radius 差异回归）。

## 34 模板库
- @34-s1 左侧 tab 切换，6 张模板瀑布流，点击套用 prompt 并切回工具 tab。
- 验证：`TemplateLibrary.test.tsx`、`App.test.tsx`。

## 35 缩放条
- @35-s1 画布右下角浮动缩放条，0.05~8 步进 1.25；适应=100%。
- @35-s2 缩放值传递 Konva Stage scale；点选坐标按 zoom 反算。
- 验证：`CanvasZoomBar.test.tsx`、`BeforeAfterSlider.test.tsx @k2-@k4`。

## 36 图层缩略图
- @36-s1 每行结果图走 `fetchResultUrl` 带 JWT 转 blob URL；原图层不显示缩略图。
- @36-b1 单张失败只隐藏该缩略图，不阻断图层行。
- 验证：`LayerPanel.test.tsx @s7/@s8`；Chrome CDP 检查 `.lp-thumb` 存在与三断点无溢出。

## 37 注册与多用户
- @37-s1 `POST /api/auth/register`：用户名白名单、8~128 字符、409 重名、422 非法输入；只返回 JWT/用户名。
- @37-s2 `allow_registration` 默认 false（fail-closed）；IP 60s 限流以 `registration_windows` 原子 upsert 为多 worker 事实源，limit≤0→429、DB 故障→503。
- @37-s3 bcrypt 72 字节上限显式校验；保留名大小写不敏感；注册用户资源按 owner 隔离（403/404）。
- @37-b1 前端错误按 HTTP 状态固定文案，不回显服务端原文。
- 验证：`test_registration.py`、`Pages.test.tsx @p3b/@p3c`、安全评审 `docs/specs/registration/progress/security-review.md`、Chrome CDP 注册流程。

## 38 多主体分割
- @38-s1 u2net 整图 + 左右重叠裁剪并集补回次级主体；纯色/近纯色素材回退中心启发式（避免弱噪声误判）。
- @38-s2 单次裁剪失败只跳过该裁剪；开关 `MULTI_INSTANCE_SEGMENT` 可关闭。
- **已知限制**：合成测试用假模型验证并集逻辑；第二只袋鼠真实素材的 u2net 真机截图缺失，需后续用该素材复核。
- 验证：`test_multi_instance_segment.py`、`test_sam_segmentation.py`。

## 39 真机验证常态化
- @39-s1 `scripts/visual_check.mjs` 检查真实 `getBoundingClientRect`、横向溢出、Konva canvas 数、缩放条、console/HTTP 错误；`--upload`/`--inject-token` 支持鉴权与上传。
- @39-s2 CI `visual-check` job 跑参数测试与 Chrome CDP 1440 门；保留 768/375 手动脚本入口。
- 验证：`node --test scripts/visual_check.test.mjs` 5/5、`.github/workflows/ci.yml`、`docs/evidence/konva-verified-{1440,768,375}.png`。

## 共同验证口径
- 后端 `python -m pytest -q`：239 passed / 1 skipped（含 radius/原子限流/fail-closed 回归）。
- 前端 `npm test`（Node 22.22.2）：83 passed；tsc/lint/build 绿。
- CI Linux 未实跑；本地 Chrome CDP 三断点实跑；真模型 provider 未在本批次调用（mock + monkeypatch 验证接线），不声称真模型效果已验证。
