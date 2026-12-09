## Judge: editor-layer-stack（任务 93–96，/editor 图层真叠加）（C1–C5 / @s1..@s4）

**Stats:** 12 files（6 改 + 6 新，含 1 二进制证据）；src diff +105/-18，新增测试 56 行，spec 三件套 85 行。≤12 files、<3000 LOC ✓；分支 `feature/agent-layer-eval`，master 未动 ✓。
**Scenario → test:**
- @s1 → `KonvaDocumentCanvas.test.tsx:33`（可见层过滤/opacity/顺序）+ `BeforeAfterSlider.test.tsx:19`（reverse 顺序 "r2,r1"）✓
- @s2 → `App.test.tsx:274`（点击 layer-r2 后 canvas-after src 不变 + active 跟随）✓
- @s3 → `KonvaDocumentCanvas.test.tsx:41-43`（各层 data-opacity 1/0.5、隐藏层不渲染）+ `BeforeAfterSlider.test.tsx:7`（DOM 降级 opacity）✓
- @s4 → 既有空态断言 ✓ / 真机 console 0 ✓ / **三断点无溢出证据 MISSING**（见 B2）
- @s5 → 前端 21 files/163 passed（声称）、tsc/lint/build 绿

### 逐条裁决（契约对照）

- **C1 多层 z 叠加 — PASS。** 数据链完整：`EditorPage.layerUrls`（256-265）→ `BeforeAfterSlider` prop（EditorPage.tsx:425）→ `stack` filter+reverse（BeforeAfterSlider.tsx:44-47）→ `Konva stack` prop（:95）→ `StackLayerView` map（KonvaDocumentCanvas.tsx:92-95）。order=[base,最新,…最旧]，filter base 后 reverse 得 [最旧…最新]，Konva 后绘制在上 → 最新在最上（与 `BeforeAfterSlider.test.tsx:22-28` 断言一致）。单层失败 `catch→null` 不影响其他层 ✓。未传 stack 走 `: after &&` 单图分支 ✓（`KonvaDocumentCanvas.test.tsx:47` 锁）。真机 konvaLayers=52 / layerRows=51，多层确已同时绘制 ✓。
- **C2 点击选中不切换 — PASS。** `onLayerPick` 仅 `setSelectedLayerId(id)`（EditorPage.tsx:268），不动 `pickedResultUrl/toolResultUrl/resultId`；afterUrl 前后恒为 `blob:…b98db815…`（真机 json）✓；高亮跟随选中（EditorPage.tsx:466）✓；`HistoryPanel.onPick={onHistoryPick}` 仍切图（:471）✓；画布保持全层叠加。
- **C3 单层 visible/opacity + DOM 降级 — PASS。** 每层 opacity/visible 独立传入 `StackLayerView`（BeforeAfterSlider.tsx:47 / KonvaDocumentCanvas.tsx:49,51）；`canvas-after`（BeforeAfterSlider.tsx:100-105）保留。
- **C4 空态/testid/导出/effect — BLOCKED（见 B1、B2）。** 空态与 data-testid 保留 ✓；`exportPng` 仍走 `resultId`（:286），点击选中不改导出目标 ✓；但 layerUrls effect 内存泄漏（B1）、三断点证据缺失（B2）。
- **C5 评审 — CHANGES REQUESTED。**

### Blockers

- **B1 `frontend/src/pages/EditorPage.tsx:256-265` — layerUrls effect 内存泄漏（必改）。** `fetchResultUrl` 内部 `URL.createObjectURL`（client.ts:432），该 effect 对每个非 base 层都新建 blob URL 却从不 revoke；依赖 `[layers]` 不稳定——`LayerPanel.tsx:161-165` 在 order/states/activeId 任一变化时都以新数组调 `onLayersChange`，即点图层、拖 opacity/visible、上下移都会重跑本 effect → 全量重拉并新建 N 个 blob URL，旧的永久泄漏（真机 51 图层，一次交互泄漏 50 个）。cleanup（:264）仅置 `alive=false`，旧 in-flight 的 pairs 到达后既不写入也不 revoke，同样泄漏。对比既有 `toolResultUrl` 的 revoke 模式（:165-199）与 `LayerPanel.useThumbnails`（:66-70）都做了释放，唯独此处遗漏。修法：缓存上一批 URL，重拉前 revoke；依赖改用稳定 key（`ids.join('|')`）避免无谓全拉。
- **B2 `docs/evidence/editor-layer-stack-check.json` / `editor-layer-stack.png` — @s4 三断点证据缺失。** C4/S4 明确要求"真机三断点无溢出/console 0"，现有证据仅 1440 单张截图 + 一份无 viewport/overflow 字段的 json（只有 layerRows/afterSrc/errors）。需补 375/768 截图与横向溢出检查（沿用 `visual_check.mjs` 口径）。

### Nits

- `EditorPage.tsx:268,466` — 用新 `selectedLayerId` 而非契约 C2 字面的 `resultId` 作选中态。行为更彻底解耦（避免 resultId 变动触发 toolResultUrl effect 重拉），满足 S2 实质，但偏离契约字面且未在 spec/notes 记录，建议补一句设计说明。
- `KonvaDocumentCanvas.tsx:23-24,57,82-83` — `stackOrder` prop + `data-stack-order` 属性专为测试断言存在，纯生产无用；可移除或注明为可观测钩子。
- `KonvaDocumentCanvas.tsx:92-95` — stack 模式每层只画 `KonvaImage`，丢失原 after 层的 transform `Group`（P0-2 主体变换）；C1 规定的 stack 画法本身如此，但画布与 `exportPng` 的 `transformRef` 会不一致，建议在 notes 写明取舍。
- `EditorPage.tsx:256-265` 与 `LayerPanel.tsx:51-74` 对同一批 result_id 各 fetch 一次，重复下载 + 双份 blob URL（与 B1 同源，属优化项）。

### Adversarial findings

- **Skeptic** — 空 `layers`/空 `layerUrls` → stack=[]→undefined→单图兼容 ✓；全失败 → layerUrls={} 优雅降级 ✓；单层 visible=false → 返回 null ✓；竞态由 `alive` 挡住覆盖 ✓；但 in-flight 旧 pairs 不 revoke 导致泄漏（B1）；点击图层经 activeId→onLayersChange→setLayers 触发全量重拉，放大泄漏。
- **Architect** — 单向数据流 EditorPage→BeforeAfterSlider→Konva ✓；selectedLayerId 解耦合理（偏离契约字面，N1）；stack 丢 transform 与导出不一致（N3）；BeforeAfterSlider 并存 active（DOM 降级）与 stack（多层）两套 opacity 语义，略复杂但自洽。
- **Minimalist** — `stackOrder`/`data-stack-order` 可删（N2）；layerUrls 与 useThumbnails 重复 fetch 可复用（N4）；未发现删测试或放宽断言（新增测试纯增量，均真 bite）。

### Verdict
- [ ] APPROVED
- [x] CHANGES REQUESTED（B1 blob URL 泄漏必改；B2 补三断点证据；Nit 建议一并处理）
