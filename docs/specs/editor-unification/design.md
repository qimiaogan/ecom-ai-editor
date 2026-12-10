# 统一编辑器设计（先设计，暂不写码）

> 触发：用户反馈「为你推荐不要显示图层，图层在右侧」「中间画布为什么那么杂」「`/design?template=…` 跟 `/editor?prompt=…&template=…` 是同一个编辑器，不要分成两种，原设计的翻转等被丢了」。
> 本轮只做只读调研与设计；任何代码改动在下一轮按本设计执行。

## 1. 结论先行

1. **不是样式问题，是两套产品**：`/editor`（EditorPage）与 `/design`（TrueLayersPage）各自有独立的数据模型、API、画布、左右面板与保存逻辑。过去只在入口上「对齐」，没有真正统一。
2. **「为你推荐」显示图层是设计错误**：模板卡片被同时赋予「整页套用」和「逐层拆用」两种职责，导致卡片内展开图层行（`tl-tpl-layers`）。图层管理本应只在右侧「图层」面板。
3. **画布杂乱有 5 个具体来源**，其中 2 个是代码 bug（对比层关闭仍渲染、文字层无高度约束），1 个是数据问题（素材本身黑底），2 个是交互噪音（每层一个 Konva Layer + 常驻 Transformer、sticky 控件条压画布）。
4. **翻转功能确实丢了**：`/editor` 有水平翻转/垂直翻转/旋转 90°/裁剪/放大 2×，`/design` 完全没有。统一时必须迁入，且要区分「整图工具」与「图层几何变换」。

## 2. 现状事实（只读调研，附证据）

### 2.1 两套页面能力对照

| 能力 | `/editor` EditorPage | `/design` TrueLayersPage |
|---|---|---|
| 数据模型 | `LayerDoc`：扁平 layers，仅 `id/visible/locked/opacity` | `TrueDocument → pages[] → layers[]`：几何/文字/z/blend 全字段 |
| 读取/写入 | `/api/layers/doc`、`snapshotLayers` | `/api/layers/document`、`updateLayerDocument`、`addLayer` |
| 撤销/重做 | 真实 `layerUndo/layerRedo` | **notify 桩，无后端** |
| AI 工具 | `ToolConsole` + `runTool` 真实调用 | **两处 AI 输入都是 notify 桩** |
| 翻转/旋转/裁剪/放大 | 有（`EditorPage.tsx:610-619`） | **无** |
| 真图层拖动/旋转/缩放/z 序 | 无（文字仅 DOM 拖动） | 有（Konva + Transformer） |
| 抠图 | 无 | 有（笔刷 + `api.matting`） |
| 模板 | 只把 prompt 写入工具台，不套图层 | 真 `applyTemplate`，支持 `?templates=` 多页 |
| 批量 | 多图跑工具 | 多模板生成多页（语义不同） |
| 历史 | `HistoryPanel` + 生成历史 | 假按钮 |
| 导出 | `fetchExportBlob(resultId, transform)` 下载 PNG | `compositePage` 只返回 result_id 并提示 |
| 顶栏 | 9 个操作（含登录/鉴权） | 6 个操作 |
| 左栏 | 6 项 | 7 项 + 抠图子页 |
| 右栏 | 图层 / 历史 / AI 助手 | AI 助手 / 页面 / 图层 |
| 测试契约 | `ed-*` 系列 | `tl-*` 系列（53+ 处） |

只在一方存在的能力详见 `docs/specs/editor-unification/design.md` 调研附件（子代理事实清单）：`/editor` 独有 ToolConsole、runTool、批量管道、历史、PNG 导出、整图翻转/旋转、`snapshotLayers`；`/design` 独有 TrueDocument CRUD、Konva 编辑、抠图、逐层拖入、多页、自动保存。

### 2.2 数据模型不兼容（这是不能「简单合并」的根因）

- 两个 store：`store.get_layer_document`（`routes_layers.py`）与 `true_layers.get_document`（`routes_true_layers.py`），同挂 `/api/layers/` 前缀但端点名不同（`/doc` vs `/document`）。
- `/editor` 的 layer = 工具产出快照行（由 result_id 派生）；`/design` 的 layer = 可编辑元素。语义冲突，无转换层。
- `LayerDoc` 没有 x/y/z/rotation/blend/字体，无法承载 `/design` 画布；`TrueDocument` 没有 result_id 快照与 undo/redo 端点。
- revision 语义不同：前者工具产出后快照递增，后者本地串行写 + 乐观锁。

### 2.3 画布杂乱的 5 个来源

1. **对比层常驻（代码 bug）**：`TrueLayerCanvas.tsx:187-188` 无条件渲染 `.true-canvas-compare`；关闭时父组件仍传 `comparePos=100`。CSS 带 `border-right:2px solid #1664ff` + 全画布暗渐变，所以「关闭」状态仍有蓝线和暗罩盖在画布上。
2. **文字层无高度约束（代码 bug）**：`TrueLayerCanvas.tsx:211-217` 的 `Text` 只设 `width`，无 `height`/`wrap`/`lineHeight`。模板长文案按固定宽度自动换行后互相重叠——截图中「店铺活动/食品级材质/5分钟沸腾…」堆叠即由此而来。
3. **素材本身黑底（数据问题）**：京东 CDN 部分 `goods_1` 图层是黑底图，image 分支原样绘制；代码只在 src 加载失败时画灰色虚线占位，不会画黑块。所以黑块不是渲染 bug，是素材选择问题，需要在模板导入/图层替换时处理。
4. **每层一个 Konva `Layer` + 常驻 `Transformer`（交互噪音）**：`TrueLayerCanvas.tsx:202` 每层独立 Layer，`:158-171` Transformer 8 锚点始终挂载。
5. **sticky 控件条压画布（交互噪音）**：`TrueLayersPage.tsx:591-620` 把文字工具栏塞进 `.tl-canvas-controls`，该容器 `position:sticky; top:0; z-index:2`，覆盖画布顶部（截图「开启对比 / 作品标题」条）。

### 2.4 模板面板为什么一直有图层行

- `TrueLayersPage.tsx:346-388`：`renderTplCard` 里卡片按钮点击 → `applyTpl(t.id)` 整页套用；随后 `activeTemplateId === t.id` 时追加 `<div class="tl-tpl-layers">`，内含可拖拽/可点击的图层行。
- 设计意图是「同一卡片既整页套用又逐层拆用」，与用户心智冲突：用户认为图层只在右侧。
- 该行为被测试硬锁：`TrueLayersPage.test.tsx` 的 `@n2`（展开行存在、draggable）、`@n3`（点击行追加强调层）、`@b1..@b5`（拖拽 MIME/落点/越界/失败兜底）。**改设计必须同步改测试契约，不能靠放宽断言蒙混。**

## 3. 设计决策

### D1 唯一入口 `/design`（用户 2026-12-10 定稿）

**只保留一个接口 `/design`**。`EditorPage` 不再作为可访问页面：其全部能力并入 `EditorWorkspace`（由 `/design` 渲染），`/editor` 只做**重定向**到 `/design` 并透传查询参数，不渲染第二套 UI。用户明确：「一个入口 /design 要包含 /editor 的功能，两个功能是一起的，他是同一个修图功能，只留一个接口」。

| 入口（唯一） | 语义 |
|---|---|
| `/design?image=<id>` | 打开指定图片，进入空白稿（吸收 `/editor?image=`） |
| `/design?prompt=<...>&template=<id>` | 预填 AI 描述 + 套用模板真图层（吸收 `/editor?prompt=&template=` 双参数） |
| `/design?template=<id>` | 套用模板的真图层，进入可编辑稿 |
| `/design?templates=<id1,id2>` | 多模板生成多页 |
| `/editor?...` | **仅重定向** → `/design?...`，不渲染页面、不保留第二套逻辑 |

同一套功能、同一套左右面板、同一套 testid。从任何旧链接进来都落到 `/design`，翻转、AI 工具、图层拖动、抠图都在同一个编辑器里。

### D2 以 `TrueDocument` 为唯一编辑数据模型

理由：用户核心诉求是「模板是可拖动的真实图层」，只有 `TrueDocument` 承载几何/文字/z/blend。`/editor` 的 LayerDoc 退居为「AI 产出快照/历史」的辅助视图，不再作为画布数据源。

- 工具产出 `result_id` → 作为图片层 `src="res:<id>"` 加入当前页（复用现有 `fetchResultUrl` 取图）。
- 历史面板 → 列出 result_id 产出记录，点击可「把该结果设为当前选中图层内容」。
- 撤销/重做 → 在前端维护 `TrueDocument` 快照栈（操作前压栈），不新增后端端点；后续如需跨会话再补后端。
- 两套后端路由暂时都保留，前端只走 `/api/layers/document` 族；`/api/layers/doc` 族仅保留给历史数据兼容。

### D3 模板面板只选模板，图层归右

- 左侧「为你推荐」卡片：**点击 = 整页套用**，不再展开任何图层行。
- 卡片 hover 提供「整页套用 / 收藏 / 分享 / 用为参考图」；不再有「逐层拆用」按钮。
- 右侧「图层」tab 顶部增加折叠区「从模板添加图层」：选模板 → 列出该模板图层 → 点击/拖入画布。逐层能力保留，但位置符合用户心智（图层在右侧）。
- 测试契约同步：`@n2/@n3/@b1..@b5` 改为针对右侧新位置；旧 `tl-tpl-layers-*` 断言迁移而非删除。

### D4 画布净化

1. 对比层改为**条件渲染**：`compareOn` 为 false 时完全不生成 DOM，蓝线和暗罩一起消失。
2. 文字层补 `height={layer.height}`、`wrap="word"`、`lineHeight={1.2}`，并用 Konva `Group` clip 限制在图层框内，杜绝跨层堆叠。
3. 所有图层合并到**一个 Konva `Layer`**，每层一个 `Group`；Transformer 仅选中且未锁定时挂载。
4. 控件条从 sticky 覆盖改为**独立非覆盖行**（正常文档流，固定 40px），不再压画布顶部。
5. 黑底素材：模板导入时对图片层做近黑像素比例检测，超标则标记 `needsReplace`，画布显示「图片需替换」占位；右侧图层行提供「更换图片」入口。导入时优先跳过纯装饰黑底层。
6. zoom 从固定 0.7 改为适配容器（保持比例居中），避免大画布被裁切。

### D5 功能全集继承（用户点名的翻转不能丢）

统一后必须同时具备：

- 整图工具：水平翻转、垂直翻转、旋转 90°、裁剪、放大 2×（从 `/editor` 迁入，作用于底图层/选中图层）。
- 图层几何：拖动、Transformer 旋转/缩放、x/y/宽/高/旋转/透明度/可见/锁定/z 序（`/design` 已有）。
- AI 工具：把 `/editor` 的 `ToolConsole` + `runTool` 接到 `EditorWorkspace`，产出 result_id → 新图层。
- 抠图：`api.matting` 笔刷能力并入左栏「工具」tab。
- 历史 + 撤销/重做：历史面板用 result_id 记录；撤销/重做用 D2 的前端快照栈。
- 批量：保留「多图跑工具」（`/editor` 语义）；多模板多页改为「页面」tab 的能力，不再叫批量。
- 导出：保留 `fetchExportBlob(resultId, transform)` 的带变换 PNG 导出，并保留 `compositePage` 用于纯图层稿合成。

### D6 测试契约：先并存，后收敛

- 过渡期 `EditorWorkspace` 同时输出 `ed-*` 与 `tl-*` testid（同一元素双属性或包裹层），让两套既有测试保持绿。
- 随功能迁移逐批把测试更新到统一 `tl-*` 命名空间，最终删除 `ed-*` 兼容层。
- 严禁「改测试让它通过」式的断言放宽：契约变更必须有对应的功能行为变更，并在 `TASKS.md` 记录映射关系。

## 4. 目标布局（文字线框）

```
┌──────────────────────────────────────────────────────────────┐
│ 顶栏 品牌 | 我的空间 | 上传 | 加入批量 | 导出 PNG | 账号      │
├────┬────────────────┬──────────────────────────┬──────────────┤
│图标│ 左栏（按 tab）  │ 控件行（非覆盖）          │ 右栏 tab     │
│rail│ AI/工具/模板/  │ 对比 / 标题 / 翻转/旋转   │ 图层|页面|   │
│    │ 文字/素材/我的  ├──────────────────────────┤ 历史|AI      │
│    │                │ 画布（干净、自适应缩放）  │              │
│    │ 模板：只卡片    │ 只有一个图层被选中时      │ 图层列表     │
│    │ 不展开图层      │ 才显示变换框              │ + 从模板加层 │
└────┴────────────────┴──────────────────────────┴──────────────┘
```

## 5. 分阶段实施（按 mini-feature 拆，每阶段独立门禁）

| 阶段 | 内容 | 验收 |
|---|---|---|
| P1 路由统一 | `/design` 渲染 `EditorWorkspace`（由 TrueLayersPage 演进）；`/editor` 仅重定向并透传参数；URL 参数语义按 D1 | `/editor?...` 真机跳到 `/design?...` 且只出现一套 UI；既有测试全绿 |
| P2 模板面板归位 | 卡片不再展开图层；右侧「从模板添加图层」；测试契约迁移 | 真机点卡片只套整页；图层只在右侧出现 |
| P3 画布净化 | D4 六项 | 真机量：关闭对比无 DOM、文字不重叠、无黑块（或显示替换占位）、控件不压画布 |
| P4 能力迁入 | D5 全部（工具/历史/翻转/批量/导出/撤销） | 两套独有功能逐一真机可用，console 0 |
| P5 数据收敛 | D2 快照栈 + result_id→图层；旧 LayerDoc 仅兼容 | 拖层/工具产出/撤销/导出全链路回归 |

每阶段 DoD：vitest 全绿 + tsc/lint 0 + 真机逐路径验证（含 `getBoundingClientRect`）+ `TASKS.md`/`HANDOFF.md` 更新。

## 6. 风险与取舍

- **最大风险**：P4 功能迁入面大，容易「做一个坏一个」。缓解：每阶段只动一个能力面，独立 micro-commit，逐项真机回归，不跨阶段批量改。
- **数据模型短期 doubled**：两套后端端点并存是现实约束，不强行合并；统一发生在前端编辑模型层。
- **黑底素材是数据问题**：代码只能兜底提示，根治要在模板导入时筛选/替换素材，属于独立任务。
- **测试契约量大**：`ed-*`/`tl-*` 双轨比一次性重写安全；收敛放到 P5 之后，不在统一当下做。

## 7. 已定稿选择（用户 2026-12-10 确认）

1. **入口**：只留 `/design`；`/editor` 仅重定向，不渲染第二套 UI。已定。
2. **撤销/重做**：先做前端快照栈，不新增后端端点（后续需要跨会话再补）。
3. **黑底素材**：保留图层但显示「需替换」占位，不静默丢数据。
