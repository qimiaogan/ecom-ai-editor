# Judge 复审（r2）：sam-segmentation

上一轮结论 NEED FIX（B1/B2/B3/B4）。本文件逐条闭环，证据以「可复跑命令 + 断言」为准，不写口头承诺。

## Blocker 闭环

| # | 上轮问题 | 处置 | 证据 |
|---|---|---|---|
| B1 | `_encode` 从 `rembg.sessions.sam` 导入不存在的 `warp_affine`，真实路径 ImportError | 重写为 `cv2.warpAffine`（对齐 rembg `SamSession.predict` 的缩放预处理），不再引用私有 `warp_affine` | `python -c "from rembg.sessions import sam; print(hasattr(sam,'warp_affine'))"` → `False`；现只导入 `apply_coords/get_input_points/transform_masks`（均存在，已实测）；`tests/test_sam_wiring.py::test_sam_encode_decode_wiring` 用假 encoder/decoder **真跑** `_encode` |
| B2 | `get_input_points` 传 tuple，实际要 dict prompt；坐标按目标尺寸归一化导致点选错位 | prompt 改 `{"type":"point","label":int,"data":[x,y]}` dict 列表，坐标保持**原图像素**（由 `apply_coords` 内部按 `input_size` 缩放） | 同上 wiring 测试断言 `decoder.last["point_labels"].shape == (1,2)`，且全程不 mock `get_input_points` |
| B3 | 8 passed 是 hollow green（`_encode`/`_sam_decode` 全被 mock） | 新增 `tests/test_sam_wiring.py`：不 mock rembg 内部函数，假 session 走通 `_encode → _sam_decode → transform_masks`；另加公共入口分派测试 `test_s2_point_mask_public_dispatch` | `pytest tests/test_sam_segmentation.py tests/test_sam_wiring.py -q` → **13 passed** |
| B4 | `_sam_failed` 失败缓存 + `test_b4` 属契约外 | 保留（可用性防御，见 Design notes），并在 `contract.md` 增补 **@b4/@b5/@b6/@b7**；`_sam_failed`/`_rembg_failed` 各有专测 | `contract.md` 边界段；`test_b4_sam_session_failure_is_cached`、`test_b5_rembg_session_failure_is_cached`、`test_b6_invalid_matting_provider_rejected`、`test_b7_empty_points_means_no_redraw` |

## Nits 处置

- @b3 无测试 → 已补 `test_s2_point_mask_public_dispatch`，断言 `point_mask` 把 `(x,y,label)` 原样透传给解码层。
- `point_mask` 的 corner / strict 分派无测试 → `matting_provider=corner` 分支由 `test_s3_corner_forces_heuristic` 覆盖（`point_mask` 用同一分派写法）；`rembg` 严格报错由 `test_s4_rembg_strict_raises` 覆盖。
- 多点混合 label 曾静默取 `points[0][2]` → 已改为「最后一个点 + 是否落在主体上」，SAM/GrabCut 共用 `_apply_point_polarity`；回归 `test_background_first_then_foreground_preserves_subject`，规则写入 `contract.md` Design notes。
- `_encode` 期间释放锁导致并发重复编码 → 已知限制：encoder 结果按图像哈希缓存，重复编码只损失算力、不影响正确性，未在本 MF 引入队列。
- 行宽超 100（`segment.py` 原 207 行）→ 已重写为 `inside/outside` 两行，`python -c` 扫描无 >100 字符行。
- `.env.example` / `config.py` 未校验 `matting_provider` → 已加 `field_validator` 白名单，`test_b6` 锁定。
- `test_b2` 注释「本环境未安装 rembg」已过时 → 改为「lazy import，未装模型也能起服务」。
- `_embeddings` 跨用例残留 → `test_b1` 加 `finally: _embeddings.clear()`。
- 模型在请求路径同步执行 → 记为 follow-up（TASKS.md「编辑历史落 PG」之后的调参轮），本 MF 不引入 ARQ 队列。

## 未闭环（如实记录）

- **SAM 点选真机验证未完成**：本机到 GitHub 下载 `sam_quant` 权重（109MB）超时，`_sam_session` 抛 `ConnectionError`，点选降级为圆形近似。参数化接线已由 wiring 测试锁住，缺的是真机权重回归。
- `_corner_points` 用 `ImageDraw.ellipse`（原 numpy 距离判定）保留：用于无模型时的点选近似，语义更直观；属契约 @s3 降级路径。
- 自动白底主图仍非 100%：深色商品贴合深色原底时 u2net 判为一体，中心残留背景色（证据 `docs/evidence/live-sam-whitebg.png`）。

## 复跑

```
cd backend
python -m pytest tests/test_sam_segmentation.py tests/test_sam_wiring.py -q   # 13 passed
python -m pytest -q                                                          # 110 passed
```
