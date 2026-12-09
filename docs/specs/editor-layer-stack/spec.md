# Spec: /editor 图层真实叠加（点击选中而非切换）

## 背景与目标
用户引用羚珑编辑页截图反馈：`/editor` 的图层应像真图层那样**在同一页面里层层叠加**（多张结果图同时可见、从底到顶覆盖），而不是点击一个图层就把画布换成那一张。`/design` 的 TrueLayerCanvas 已是真叠加，本轮只改 `/editor`。

## 现状根因
- `EditorPage.onLayerPick(id)` → `fetchResultUrl(id)` → `onHistoryPick(id, url)` → `setResultId(id)` + `setPickedResultUrl(url)`；
- `BeforeAfterSlider` 的 `afterUrl = pickedResultUrl || toolResultUrl` 永远单张；`KonvaDocumentCanvas` 只画一个 `after` 层；
- `LayerPanel` 的 visible/opacity 只作用于 `activeId` 那一张，层之间没有关系。

## 场景
### S1 多层叠加（@s1）
- Given 上传一张图后跑 2–3 个工具（产生多个结果层）
- When 查看 `/editor` 画布
- Then 所有可见结果层按 z 顺序从底到顶同时绘制（底图为最下层），不是只显示最后一张。

### S2 点击=选中（@s2）
- Given 画布有多层叠加
- When 点击右侧图层行
- Then 该层被标记为选中（图层行高亮 + 画布上该层可见反馈），**画布不切换/不只剩那一张**；对比滑杆仍作用于「底图 ↔ 最顶可见结果」的对比语义（保留既有行为）。

### S3 单层状态（@s3）
- Given 多层叠加
- When 对某层设置 visible=false 或 opacity=50%
- Then 只有该层在叠加中隐藏/半透明，其它层不受影响。

### S4 兼容与回归（@s4）
- 无图空态仍显示「先上传一张商品图」且不渲染图层行（C1 不改）；
- `canvas-before/canvas-after`、图层行 `data-testid`、工具执行链路不变；
- 真机三断点无溢出、console 0 error。

## 约束
- 不改后端；不引入新依赖；只动画布/图层数据链组件与测试；模式 A TDD + judge。
- 结果图 URL 走 JWT `fetchResultUrl` blob，不直接 `<img src>` 裸 URL。
