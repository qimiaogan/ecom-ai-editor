# 笔画智能抠图接入真图层 — 规格

## 背景与目标

用户在 `/design` 真图层编辑器上传一张平图后，需要像 Photoshop 快速选择那样用笔刷修正选区并把主体拆成独立图层；当前 `brush` 工具只是像素级硬擦，`segment.point_mask` 只接单点，没有「智能抠图」入口，且换图会重置图层。

目标：
1. 笔画（前景/背景）作为 GrabCut 的种子，重算软边 mask，保留毛发半透明边缘。
2. 拆层结果作为两个独立图层写回当前页面：主体层（透明 RGBA）+ 背景层（原图或重建）。
3. 换一张图时保留已有图层，只替换底图层的 src。

## 设计要点

- **不引入新模型**：复用 `cv2.grabCut(..., GC_INIT_WITH_MASK)`，把笔画展开成 `GC_FGD`（前景保留）/ `GC_BGD`（背景擦除）种子，再用 `GC_PR_FGD/GC_PR_BGD` 让算法自动推断其余像素。
- **自动打底**：无笔画时退化为现有 `segment.auto_background_mask()`（rembg/SAM 自动分割）；有笔画时以笔画为准重算。
- **软边**：alpha 走现有 `mask_ops.feather/erode` 与 `pixels` 的 alpha 合成，避免硬边。
- **图层写回**：subject 层 `type=image, src=<res id>, z=当前最大+2, opacity=1`；background 层 `z=当前最大+1`；原 base 层保留但 `visible=false`（非破坏）。
- **换图保留**：上传新图时不再 `fetchLayerDocument(newId)` 覆盖文档，改为把 base 层 `src` 指向新上传图（或新增一个 image 层），其它层保持。

## 场景

- @sc1 笔画种子分割：前景笔画涂主体、背景笔画涂背景，mask 保留主体且边缘软。
- @sc2 拆层端点：POST 后端点，返回文档含 subject/background 两独立层，z 顺序正确，原 base 不可见。
- @sc3 安全与边界：owner 隔离（他人 image_id 404）、revision 冲突 409、无笔画时自动分割兜底、配额扣减。
- @sc4 前端画笔交互：左栏「智能抠图」入口，前景/背景笔刷切换，画布涂点收集为 strokes 并可视化。
- @sc5 换图保留：上传新图后原有图层数量与字段不变，仅底图 src 更新。
