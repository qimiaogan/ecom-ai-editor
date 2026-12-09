# 真图层架构重做 — 契约（用户已批准）

## C1 Layer 模型（@t1）

后端 `LayerIn` 字段（全部必填或显式默认）：
```
id: str
type: "image" | "text" | "shape"
name: str
src: str | null          # 内容来源：asset_id / result_id / 无
content: str | null      # text 类型的文字内容
x/y: float               # 页面坐标（原图像素）
width/height: float
rotation: float          # 度
opacity: float 0..1
visible: bool
locked: bool
z: int                   # 层级顺序，越大越上
blend: str               # normal/multiply/screen/overlay
```
`Page` 模型：`id/name/width/height/background/layers[]`。
`LayerDocument` 新增 `pages_json`（多页）；保留 `layers_json` 兼容旧数据，读取时若只有旧格式则迁到第 0 页。
所有写操作带 revision 乐观锁（409）。

## C2 模板层组（@t2）

- 新表 `template`（id/owner/name/pages_json/created_at）；owner 为 `system` 或用户。
- `POST /api/templates` 创建、`GET /api/templates` 列表、`POST /api/templates/{id}/apply` 套用。
- apply 接受 `{image_id, page_id}`，把模板页的层组**深拷贝**生成新 id 写入目标页，每个层独立；返回新 document。
- 系统模板至少 2 个，每个 ≥3 个不同类型层（含 image + text）。

## C3 合成导出（@t3）

- `POST /api/layers/composite` 接受 `{image_id, page_id, format}`；后端 PIL 按 z 顺序把所有 visible 层合成（图片层贴 src、文字层用 PIL 字体绘制、opacity/blend/rotation 生效），返回新 result_id + URL。
- owner 校验、失败时 4xx/5xx 明确错误，不返回半成品。

## C4 Konva 多元素画布（@t4）

- `KonvaDocumentCanvas` 改为接收 `layers: Layer[]` + `selectedId` + `onSelect/onTransform`。
- 每个层渲染为独立 `<Group>`/`<KonvaImage>`/`<Text>`；点击选中、拖动改 x/y、Transformer 缩放旋转；锁定层不可变换。
- 保留对比滑杆与点选模式（仅在单层选中时可用）。

## C5 素材/模板真语义（@t5）

- 素材点击：调 `POST /api/layers/add` 新增一个 image 图层（src=asset_id），不是跑工具。
- 模板点击：调 apply，页面上出现 N 个独立层，右侧图层面板同步显示 N 行（各有类型图标）。

## C6 布局与中文（@t6）

- 左侧四栏控制台：AI 助手（对话+选中层上下文）、模板、素材、工具（非 AI 工具条仍在画布上方）。
- 右侧两面板：页面（页面列表、背景、尺寸）+ 图层（层列表、顺序、可见/锁定/透明度）；历史作为页面面板内可折叠「高级 · 操作记录」，默认收起。
- 所有用户可见英文标签中文化（TOOL_LABELS 已有映射补齐；`REGION/RETOUCH/DELIVER/GENERATE` 分组改中文）。

## C7 测试与验证（@t7）

- 后端 pytest：模型字段、owner 隔离、模板 apply 深拷贝、合成导出、迁移。
- 前端 vitest：图层渲染数量、选中/变换、素材单层、模板层组、布局中文。
- 真机：用 `E:\selfMedia\图片\33760392_142951974104_2.jpg` 上传后**亲自点击**每个按钮，通过 DOM/API 读取层数和每层字段（不只看截图）。
- judge + security-reviewer 评审；HANDOFF/TASKS 更新；本地提交不 push。
