## Judge: editor-layer-stack 终审（B1 in-flight 残留复验）（@s1..@s4）

**Stats:** 本轮仅 `EditorPage.tsx:264-270` 一处修复；前端 21 files/163 passed、tsc/lint/build 全绿；三断点证据全 pass。
**Scenario → test:** @s1 → `BeforeAfterSlider.test.tsx:19` / `KonvaDocumentCanvas.test.tsx:33` ✓；@s2 → `App.test.tsx:290-293` ✓；@s3 → `KonvaDocumentCanvas.test.tsx:41-43` ✓；@s4 → `editor-layer-stack-check.json` 三断点全 pass ✓。契约测试未删/未放宽。

### 上轮 blocker 复核

- **B1 in-flight 残留 — 已消除 ✓。** `EditorPage.tsx:264-270` 先 `pairs.filter` 得到成功的 `[id,url]`，再在 `if (!alive)` 分支对 `loaded` 逐个 `URL.revokeObjectURL(url)` 后 return；`alive` 才 `Object.fromEntries` 提交。逻辑与既有 `toolResultUrl:175-178` 策略一致。失效批次的 blob 从未写入 `layerUrlsRef`/state，revoke 后无人引用（每 URL 由 `createObjectURL` 独立新建，`client.ts:432`），不存在双重 revoke 或误伤当前 stack。

### 新增 blocker

- 无。diff 仅此一处，未引入死代码/重复/新依赖/调试残留。

### 遗留 Nits（非阻塞，与上轮相同）

- `EditorPage.tsx:256` — `layerKey` 用 `join("|")` 含顺序，`moveUp` 改顺序会触发无谓全量重拉（URL 只依赖 id）；建议排序后 join。
- `EditorPage.tsx:277` — cleanup 仍仅 `alive=false`，已提交到 `layerUrlsRef.current` 的 URL 在组件卸载时未主动 revoke；卸载后 in-flight 那批已被新分支覆盖，但已提交那批残留（size 有限，非泄漏增长）。

### Verdict
- [x] APPROVED
- [ ] CHANGES REQUESTED
