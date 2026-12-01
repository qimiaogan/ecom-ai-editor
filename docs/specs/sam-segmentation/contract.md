# sam-segmentation — 契约（Gate 1 已批准）

批准依据：用户 2026-11-30「进行下一步」，对应 `TASKS.md` 排队首位任务。

## 目标
用真实主体分割替代当前中心矩形/圆形近似：自动换背景能准确圈出商品主体、点选能按 SAM 掩码生成选区；模型不可用时保持原启发式。

## 场景
- @s1 `auto_background_mask(img)` 在 `matting_provider=auto|rembg` 且 rembg 可用时返回围绕主体的 mask（255=可重绘背景），主体内部为 0。
- @s2 `point_mask(img, [(x,y,label)])` 在 SAM 可用时按点选生成掩码：label=1（前景保留）→ 主体内 0；label=0（背景重绘）→ 对应区域 255。
- @s3 `matting_provider=corner` 强制走现有启发式，不加载 rembg/SAM。
- @s4 模型不可用 / 异常时按配置降级：`auto` 回退启发式，`rembg` 显式报错（不静默降级）。

## 边界
- @b1 同一张图的 SAM embedding 复用（避免重复编码）。
- @b2 外部模型依赖 lazy import；未安装 rembg 时模块可正常导入。
- @b3 不改前端交互协议：仍接受像素坐标 `(x,y,label)`。
- @b4 SAM 会话加载失败后本进程不再重试（失败标志缓存），避免每个请求卡在模型下载；重试需重启进程。
- @b5 rembg 会话加载失败同样缓存失败标志（同上，防并发请求反复持锁下载）。
- @b6 `matting_provider` 取值白名单 `auto|rembg|corner`，非法值（如 `RemBG`）启动即报错，不静默按 auto 降级。
- @b7 空点集 `points=[]` 返回全 0 mask（不重绘任何像素），不抛错。
- @b8 SAM 不可用时（`auto` 模式）按点种子走 GrabCut 分割；GrabCut 也失败才回退圆形近似，
  `rembg` 严格模式始终显式报错。
- @b9 GrabCut 仅收到前景种子时，自动在离前景最远的角补背景种子；仅收到背景种子时，把画布中心当默认前景，
  越界点忽略。任一种子缺失都会让 cv2.grabCut 抛断言，必须避免。

## Design notes
- rembg 2.0.57 的 SAM 无「点选」公共入口（`rembg.remove` 的 `sam_prompt` 在 2.0.57 不可用），
  故 `_encode`/`_sam_decode` 按其 `SamSession.predict` 的预处理与解码接线对齐（`cv2.warpAffine` 缩放到
  `(684,1024)`、`get_input_points(dict prompt)`、`transform_masks` 还原原图尺寸）。该实现对 rembg 版本有强耦合，
  升级 rembg 必须重跑 `tests/test_sam_wiring.py`（不 mock 内部函数的接线测试）。
- @b4/@b5 的失败缓存是**可用性防御**（远程模型权重下载超时时，避免每个请求串行阻塞），代价是网络恢复后需重启进程。
- 多点以**最后一个点**为准（用户最新意图）：背景点落在主体上才反转整张主体掩码，其余情况一律保留主体、重绘背景。
  SAM 与 GrabCut 共用 `_apply_point_polarity`，避免两路语义分叉；`corner` 强制模式仍按旧圆形语义（契约 @s3）。
- 真机门禁是 opt-in：`RUN_SAM_REAL=1 pytest tests/test_point_fallback.py -q`（需本地缓存 `sam_quant` 权重约 112MB）。
  本轮实跑证据：`docs/evidence/live-sam-real.json` + `live-sam-point-real-mask.png`（coverage 0.8977，背景点 255、主体点 0）。
