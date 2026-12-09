# 笔画智能抠图接入真图层 — 契约

## C1 笔画种子分割（@sc1）

`backend/app/edits/segment.py` 新增 `scribble_mask(img, strokes, base=None) -> Image.Image`：
- `strokes: list[tuple[int,int,int,int]]`，每项 `(x, y, radius, label)`；`label=1` 前景保留、`label=0` 背景擦除。
- 把每个笔画的圆形覆盖区域栅格化为 GrabCut 硬种子：前景 → `GC_FGD`，背景 → `GC_BGD`；其余像素初始化 `GC_PR_FGD/GC_PR_BGD`（有 base mask 时用 base 初始化）。
- 调 `cv2.grabCut(..., GC_INIT_WITH_MASK)`，输出主体 alpha（0..255），边缘 `feather` 由调用方控制。
- 笔画为空时返回 `base` 或 `auto_background_mask(img)` 的补集（主体 alpha），保证向后兼容。

## C2 真图层拆层端点（@sc2）

`POST /api/layers/matting`，请求体：
```
image_id: str          # 必填，owner 校验
page_id: str | None    # 默认第一页
strokes: list[tuple[int,int,int,int]]  # (x,y,r,label) label=1前景/0背景，max 200 条，坐标 ±100000，r 1..256
feather: int = 2       # 0..16
revision: int | None   # 乐观锁，冲突 409
```
行为：
1. `_guard(user, image_id)`，失败 404。
2. `consume_quota(user, 1)`，不足 429。
3. 取当前页，读 base image 层 src（无图片层 400），从 store 读图（owner 校验，失败 404）。
4. `scribble_mask` 得主体 alpha，`feather` 后生成 subject RGBA（原图像素 + alpha）存 `res:<id>`；背景层用原图作为 src（非破坏，不做 inpaint 以省配额）。
5. 在当前页追加 background 层（z = max+1，name「背景」）与 subject 层（z = max+2，name「主体 · 智能抠图」），把原 base 层 `visible=false`；revision+1，返回 document。

## C3 安全与边界（@sc3）

- owner 隔离：所有 src 读取走 `store.get_bytes/owner_allowed`；他人 image_id/素材 404。
- 输入校验：strokes 数量上限 200、坐标与半径范围、feather 0..16；超限 422。
- revision 冲突 409；配额不足 429。
- 无笔画：`scribble_mask` 用自动分割（u2net/GrabCut）兜底，不得 500。
- 不返回半成品：任一步失败抛对应 HTTP 异常，不写文档。

## C4 前端画笔交互（@sc4）

- `TrueLayersPage` 左栏新增第五个入口「抠图」；面板含「智能抠图」说明、前景/背景笔刷切换、笔刷半径输入、「开始抠图」「清空笔画」按钮。
- `TrueLayerCanvas` 新增 props：`mattingMode: "off"|"fg"|"bg"`、`strokes: number[][]`、`onStroke: (x,y,r,label)=>void`；在 Stage 上叠加 `Circle` 可视化笔画点（前景绿/背景红），画笔模式点选 Stage 坐标（换算画布坐标）写 strokes，不触发图层选中/拖动。
- 点击「开始抠图」调 `api.matting(image_id, page_id, strokes, revision)`（feather 用后端默认 2，前端不暴露该高级参数），返回文档 setDoc；笔画清空。
- vitest 覆盖：入口可见、模式切换、画笔点击产生 stroke、端点调用后图层数量增加。

## C5 换图保留（@sc5）

- `TrueLayersPage.upload()`：若已有 doc/imageId，不再 `fetchLayerDocument(newId)` 覆盖；改为把当前页最底层 image 层的 `src` 设为新 `image_id`（走 `updateLayerDocument`），其它层不变。
- 若没有 doc（首次上传），按原逻辑 `fetchLayerDocument(newId)` 创建新文档。
- vitest 覆盖：首次上传建文档；二次上传保留 N 层且只改 base src。

## C6 测试与验证（@sc6）

- pytest：@sc1..@sc3 每条至少一测试，mutation 验证笔画种子真改变 mask；owner/越权/revision/配额用例。
- vitest：@sc4..@sc5 行为断言，不整体 mock 画布组件。
- 真机：上传 `E:\selfMedia\图片\33760392_142951974104_2.jpg`，点「抠图」→ 前景笔刷涂主体 → 背景笔刷涂背景 → 开始抠图 → DOM 读图层数（base + background + subject）+ 再次换图验证层数不变。
- judge + security-reviewer 评审；HANDOFF/TASKS 更新；本地提交不 push。
