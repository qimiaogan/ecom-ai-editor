# Contract: editor-layer-stack

## C1 叠加数据（@s1）
- `EditorPage` 新增 `layerUrls: Record<string, string>`，根据 `layers`（LayerView[]，顺序即 z 从底到顶）拉取每张结果图的 blob URL（`api.fetchResultUrl`），失败不影响其它层。
- `KonvaDocumentCanvas` 新增可选 prop `stack?: { id: string; url: string; opacity: number; visible: boolean }[]`。存在时按数组顺序绘制：底图（before）在最下，随后每个 `visible` 层以 `Layer opacity={opacity/100}` + `KonvaImage` 绘制；不再只画单个 `after`。
- 未传 `stack` 时行为与现状完全一致（向后兼容）。

## C2 点击选中不切换（@s2）
- `EditorPage.onLayerPick(id)` 不再调用 `onHistoryPick(id,url)`、不再 `setPickedResultUrl(url)`；改为只 `setResultId(id)`（选中态）并保留 `pickedResultUrl/toolResultUrl` 作为「顶层结果」供对比滑杆使用。
- 点击图层后画布仍显示所有可见层；图层行 `.active` 高亮跟随 `resultId`。
- `HistoryPanel.onPick` 行为保持不变（历史点击仍切换到那张，属历史语义）。

## C3 单层可见/透明度（@s3）
- `BeforeAfterSlider` 把 `layers`（含 visible/opacity）映射成 `stack` 传给 `KonvaDocumentCanvas`；LayerPanel 的 order 索引越小层级越高（数组首项=最新），映射时 `.reverse()` 使最新结果绘制在最上层；每层 opacity/visible 独立作用于对应 Konva Layer。
- DOM 降级 `<img data-testid="canvas-after">` 仍指向最顶可见结果（保留既有断言）。

## C4 回归（@s4）
- 空态 `hasImage=false` 仍无图层行；`canvas-before/canvas-after`、`konva-stage-host` 等 data-testid 保留；前端全量绿、真机三断点无溢出/console 0。

## C5 评审
- judge 对照 C1–C4 逐条裁决，无 blocker 方可提交。
