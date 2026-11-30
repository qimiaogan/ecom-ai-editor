## Judge: sam-segmentation（@s1..@s4 / @b1..@b3）

**Stats:** 5 文件（4 改 + 1 新增测试），约 +325 / -29 行；分支 `feature/sam-segmentation`，改动均在工作区，master 未动。超 ~200 行 → 已执行对抗式评审。

**Scenario → test:**
- @s1 → `test_s1_auto_mask_uses_rembg_alpha` ✓（真实路径经 `auto_background_mask→_sam_auto`，仅 mock 外部模型边界）
- @s2 → `test_s2_point_mask_uses_sam` ✗ **存在但失效**：直接测私有 `_sam_point_mask`，且把 `_sam_decode`/`_sam_embedding` 全部 mock，真实实现从未被执行（见 B1/B2/B3）
- @s3 → `test_s3_corner_forces_heuristic` ✓（仅覆盖 `auto_background_mask`；`point_mask` 的 corner 分派未测）
- @s4 → `test_s4_auto_degrades_on_model_error` + `test_s4_rembg_strict_raises` ✓（fail-open / strict 两分支均命中真实分派逻辑，断言正确）
- @b1 → `test_b1_embedding_cache_reused` ✓（读断言确认：同图两次调用后 `len(calls)==1`，缓存**确实命中**；但 `_encode` 本身被 mock）
- @b2 → `test_b2_module_import_without_rembg` ✓
- @b3 → （MISSING，无专门测试；仅靠 `builtin.py` 签名未变 + 真机 CDP 间接覆盖）
- @b4 → `test_b4_sam_session_failure_is_cached`（**契约无 @b4**，属契约外测试，见 B4）

### Blockers
- `backend/app/edits/segment.py:137` `_encode` 里 `from rembg.sessions.sam import warp_affine` —— 锁定的 `rembg==2.0.57` **不导出该符号**（实测 `hasattr(...)=False`）。实跑 `segment._encode(...)` 抛 `ImportError: cannot import name 'warp_affine'`。@s2 真实编码路径完全不可执行，配了 SAM 模型也会在编码前就崩。
- `backend/app/edits/segment.py:157,164` `_sam_decode` 把 `prompt` 构造成 `(x_norm,y_norm,label)` tuple 传给 `get_input_points()`；rembg 2.0.57 的该函数要求 `{"type":"point","data":[x,y],"label":...}` 字典列表。实测抛 `TypeError: tuple indices must be integers or slices, not str`。另外坐标按**目标尺寸** (1024×684) 归一化而非按原图尺寸/原图像素传入，即使格式改对，点选位置也会错位。@s2 无法满足。
- `backend/tests/test_sam_segmentation.py:51-60,113` 测试把 `_sam_decode` 与 `_encode` 整个 mock 掉，8 passed **绿在错误断言上**：上面两处崩溃被 mock 完全掩盖，测试不会因真实行为损坏而失败，违反「测试要咬到真实代码路径」。必须补一个不 mock SAM internals 的接线测试（可用假 encoder/decoder session 走通 `_encode → _sam_decode → _sam_point_mask`），@s2 才算有有效回归。
- `backend/app/edits/segment.py:24,103-104,110-112` + `backend/tests/test_sam_segmentation.py:131-149` **PRUNE**：`_sam_failed` 失败缓存 + `test_b4` 无任何契约场景/边界支撑（契约边界只有 @b1/@b2/@b3）。这是契约外生产代码 + 契约外测试；按「prune it」删除。若确需保留以避免下载阻塞，须在 `contract.md` 增补 @b4 并重新过 Gate，不能在评审里既成事实。

### Nits
- @b3 无测试：补 `test_point_mask_accepts_pixel_coords`，断言公共 `point_mask()` 把 `(x,y,label)` 原样透传。
- `point_mask` 的 corner / rembg-strict 分派无测试（只有 `auto_background_mask` 有）；两份重复逻辑有漂移风险。
- `segment.py:194` 仅用 `points[0][2]` 决定整张 mask 极性；多点混合 label 时静默取第一个，而契约的 `points` 是复数。
- `segment.py:116-132` 锁在 `_encode` 期间释放，并发同图请求可能重复编码（@b1 只在串行下成立）。
- `segment.py:196` 行宽 102，超 backend-style 的 100 字符限制；`segment.py:136,156` 函数内重复 `import numpy as np`（模块顶部已导入）。
- `config.py:58` / `.env.example:26` 未校验 `matting_provider` 取值，拼错会静默按 auto 降级、strict 模式失效；backend-style 要求边界校验。
- `segment.py:66-74` `_corner_points` 从 numpy 距离判定改为 `ImageDraw.ellipse`，属契约外 drive-by 重写（栅格化语义变化），建议回退。
- `requirements.txt:28` `rembg==2.0.57` 传递依赖很重（onnxruntime/scikit-image/pymatting 等）；注释称 onnxruntime 已在环境，请确认与 `numpy==1.26.4` 兼容，否则镜像构建可能冲突。
- `test_sam_segmentation.py:122` 注释「本环境未安装」已过时（rembg 已入 requirements）；全局 `_embeddings` 跨测试残留，`test_b1` 会留下 `image_embedding=None` 的缓存项，建议测试内清理。
- 模型在请求路径同步执行（`builtin.py:24-27` 直调），与 backend-style「GPU/model work NEVER in request handler」相悖；本 MF 未引入队列，记为 follow-up。

### Adversarial findings
**Skeptic（假设它是坏的）**
- B1/B2 为实测崩溃，且 auto 模式下被降级静默吞掉（仅 `logger.debug`）：用户点选永远拿不到真实分割且无告警，问题可长期潜伏——真机 SAM 下载超时恰好掩盖了它。
- 空 `points` 返回全 0 mask（无重绘）未定义、无测试。
- `_sam_session` 失败永久缓存：网络恢复后本进程永不重试，运维不可恢复，且该行为本身契约外。
- 并发同图重复编码、`matting_provider` 任意字符串导致 strict 静默失效（见 Nits）。

**Architect（是否贴合）**
- `edits/segment.py` 直接调用 rembg/SAM，绕过 backend-style 规定的 `ImageProvider` Strategy；matting 是否纳入 provider 抽象需拍板。
- 根因是设计选择：重写 rembg `predict()` 内部流程并引用其私有函数，对 rembg 版本强耦合（`warp_affine` 不存在、`get_input_points` 签名不符）。更稳妥的是走 `rembg.remove(..., sam_prompt=...)` 公共入口，或 vendor 固定实现。契约无 Design notes 段，该选择未记载、无从豁免。
- `_sam_auto` 命名误导（实际是 rembg u2net，非 SAM），建议 `_rembg_auto`。依赖方向 `edits → core.config` 单向，OK。

**Minimalist（什么可以删）**
- `_sam_failed` + `test_b4`：契约外，删（或补契约重过 Gate）。
- `_CACHE_LIMIT=4` 的 LRU：@b1 只需「同图复用」，单槽足够，4 槽属投机。
- `_corner_points` 重写与函数内重复 import：可删/回退。
- `test_s2` 测私有函数而非公共 `point_mask`：改测公共入口才能覆盖分派逻辑。

### DoD
- pytest 105 passed（申报）/ sam 8 passed（复跑确认）——但 @s2 的 8 passed 是 hollow green（见 B3）。
- coverage ≥80% 未独立核验；关键 SAM 接线行（`_encode`/`_sam_decode`/`_sam_session` 成功路径/`_rembg_session`）实际 0% 覆盖。
- ruff 未安装，无法本地验证；已发现 1 处超长行。
- 文件 5 ≤12、行数 ~354 <3000、master 未改动：✓。

### Verdict
- [ ] APPROVE
- [x] NEED FIX（= CHANGES REQUESTED；含 B4 强制 PRUNE）
