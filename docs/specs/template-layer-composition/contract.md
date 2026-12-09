# Contract — template-layer-composition

## C1 左栏导航（@n1）
`TrueLayersPage` 左栏依次渲染 6 项：`templates`(模板)、`text`(文字)、`assets`(素材)、`tools`(工具，带 `AI` 徽标)、`team`(团队)、`mine`(我的)。每项带 `data-testid="tl-left-${key}"`、`aria-current={leftTab===key}`、`.tl-left-icon`。`tl-left-matting` 作为工具面板内入口保留（带 `.tl-left-icon` 与中文标签，点击打开抠图面板）；`tl-left-ai` 不得出现（AI 在右栏）。图标沿用本地 SVG，不新增外链资源。

## C2 模板 = 预分层图片（@n2）
`listTemplates()` 返回的 `pages` 必须保留在前端状态中。模板卡 `tl-tpl-${id}` 保留「一键套用整页」语义；点击模板卡同时把该模板设为选中并显示其 `pages[0].layers` 的独立图层行 `tl-tpl-layer-${templateId}-${index}`，行内显示层名与类型（图片/文字），图片层有 `src` 时显示缩略图。每行 `draggable="true"` 并有中文 `aria-label`。

## C3 拖入画布组合（@n3）
模板图层行 `dragstart` 写入 `application/x-rb-template-layer` = `{kind:"template-layer", templateId, layerIndex}`。`TrueLayerCanvas` 宿主 `onDragOver` 仅对该 MIME 调 `preventDefault()` 并设 `dropEffect="copy"`；`onDrop` 解析载荷、校验 kind、用 `currentTarget.getBoundingClientRect()` 与 `zoom` 把指针视口坐标换算为页面坐标（居中落点、钳制到页面内），经 `onDropLayer(spec, x, y)` 回调页面。页面据 layerIndex 取模板层字段调用 `api.addLayer`，生成的独立图层追加到当前页；已有图层不被替换。点击图层行走同一添加逻辑（落点用模板层原 x/y）。

## C4 我的/团队（@n4）
`mine` 面板显示当前稿（`imageId`、页数、当前页图层数），并提供「保存当前页为模板」按钮：调用 `api.createTemplate(name, pages)`，成功后刷新模板列表并提示；无图时按钮禁用。`team` 面板显示诚实占位文案（团队共享暂未开放），不得伪造成员/邀请等不存在的交互。

## C5 既有契约保持（@n1,@n2）
既有 testid 与行为不得破坏：`tl-tpl-${id}` 一键套用、`tl-asset-${id}` 单层加入、`tl-add-text`、`tl-left-matting`/`tl-matting-panel`/`tl-brush-*`/`tl-matting-run`、`tl-right-tab-*`/`tl-ai-prompt`/`tl-ai-run`、Konva 内部拖动 `onChange` 写回、连续笔刷采样上限 200。

## C6 视觉与响应式（@n5）
1440/768/375 三断点：nav 保持 56–64px 竖栏、6 项全部可见、图标用 `mask-image` 着色（`.tl-left-icon` 的 `maskImage !== "none"`，选中项 `backgroundColor === "rgb(22, 100, 255)"`；`<img>+currentColor` 无法真着色，故不采用 naturalWidth 指标）、AI 徽标可见；`scrollWidth <= innerWidth + 2`；console/page errors = 0；左面板/画布/右栏无重叠。模板图层行在窄屏仍可点击加入（拖放入口可降级）。

## C7 质量门禁（@n6）
TDD 先写失败测试再实现；全量 `vitest` + `npm run lint` + `npm run build` 绿；judge 对照本契约 0 blocker；不删/不放宽既有断言；临时脚本清零；本地提交（不 push）。

## 边界
- @b1 未上传图片时拖入：drop 回调不触发添加，UI 保持空态引导。
- @b2 非法/未知 MIME 或 kind 的 drop：忽略，不抛异常、不改文档。
- @b3 模板无 pages 或层索引越界：忽略该 drop，不添加空图层。
- @b4 模板层 `src` 为 `res:`/`bg-asset:`/裸 id：缩略图走既有 `fetchResultUrl/fetchAssetUrl` 链路，失败静默不影响行渲染。
- @b5 页面尺寸/坐标：落点钳制到 `[0, page.width-height]` 与 `[0, page.height-height]`（负区间归零），避免越界图层。
