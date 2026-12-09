## Judge: editor-layer-stack 复审（B1/B2 回归）（@s1..@s4）

**Stats:** 本轮 1 代码文件 + 4 证据文件（JSON + 3 截图）；前端 21 files/163 passed、tsc/lint 绿。
**Scenario → test:** @s1 → `BeforeAfterSlider.test.tsx:19` / `KonvaDocumentCanvas.test.tsx:33` ✓；@s2 → `App.test.tsx:290-293` ✓；@s3 → `KonvaDocumentCanvas.test.tsx:41-43` ✓；@s4 → 三断点证据（下）✓。契约测试均未被删/放宽。

### B1 核对

- **依赖去重 — 生效 ✓。** `layerKey`（`EditorPage.tsx:256`）只由非 base 层 id 组成。点图层改 `selectedLayerId`、拖 transparency/visible 改 `states`，均不改 id 集合 → `layerKey` 不变 → effect 不重跑（`LayerPanel:161-165` 虽回调新数组，但 key 稳定）。主路径"点一下泄漏 50 个"已消除。
- **rAF 释放时机 — 安全 ✓，非 blocker。** 被 revoke 的 `previous` 与当前 stack 用的 `next` 是不同的 blob URL（`client.ts:432` 每次 `createObjectURL` 新建），新 stack 不受影响；旧 Image 在上一批已加载解码（中间隔完整 `Promise.all`），revoke 不影响已解码 Image；即便旧图未 onload，`url` 变化时 `useLoadedImage` cleanup 已置 `alive=false`（`KonvaDocumentCanvas.tsx:36`）不会写回。形态与既有 `toolResultUrl` 延迟 revoke（`:188-194`）一致。

### B2 核对

- **充分 ✓。** `editor-layer-stack-check.json` 含 1440/768/375 三断点，各 `pass:true`、`scrollWidth≤innerWidth`（0 / -15 / -15，无横向溢出）、`errors:[]`、点击前后 `afterSrc` 恒为同一 blob（@s2 不切换）；三张截图 `editor-layer-stack-{1440,768,375}.png` 均在。375 窄屏有画布内部横向滚动条，但页面级无溢出，符合 C4/S4 口径。

### Blockers

- **`frontend/src/pages/EditorPage.tsx:264` — B1 in-flight 残留泄漏（上一轮 B1 子项，未修）。** `if (!alive) return;` 在 effect 被 cleanup 后丢弃旧 in-flight 的 `pairs`，既不写入也不 revoke 其中的 blob URL。当 `layerKey` 真正变化（新增/撤销/重做结果层）且旧 fetch 未返回时，这批 URL 泄漏（51 层时可达一批 ~50 个）。同文件 `toolResultUrl` effect（`:175-178`）已正确处理 `!alive` 时 revoke，此处为明确疏漏。修法：`if (!alive) { Object.values(next-from-pairs)... revoke; return; }`。

### Nits

- `EditorPage.tsx:256` — `layerKey` 用 `join("|")` 含顺序；`moveUp`（`LayerPanel.tsx:186-193,268-270`）改变 order 会触发无谓全量重拉（URL 只依赖 id，不依赖顺序）。建议排序后 join 或改用 id 集合 key。不影响正确性。
- `EditorPage.tsx:257` — 组件卸载时未 revoke `layerUrlsRef.current`（对比 `pickedResultUrl:161-163`、`toolResultUrl:196-199` 有卸载清理）；SPA 路由切走会残留一批 blob。

### Adversarial findings

- **Skeptic** — rAF 与 React commit 竞态已论证安全（previous≠next URL + alive 保护）；残留仅在 layerKey 真变 + in-flight 窗口触发（:264）。
- **Architect** — 单向数据流与延迟释放策略与 toolResultUrl 对齐；:264 与 :175-178 处理不一致是唯一真实缺口。
- **Minimalist** — 无死代码；`data-stack-order` 测试钩子同上轮，保持。

### Verdict
- [ ] APPROVED
- [x] CHANGES REQUESTED（B1 in-flight revoke 残留；B2 已充分，rAF 时机与依赖去重确认 OK）
