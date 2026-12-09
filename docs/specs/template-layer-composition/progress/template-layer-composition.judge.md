## Judge: template-layer-composition  (C1–C7 / @n1..@n6 / @b1..@b5)

**Stats:** 7 tracked modified（355 insertions / 21 deletions）+ 8 untracked（spec 3 件、.impeccable.md、evidence 4 件）. 分支 `feature/agent-layer-eval`，HEAD `9a7449c`，master 未触碰. <3000 行达标；若按“全部新增文件”计数约 15 个，超出模式 A ≤12 文件白名单（见 Nits）.

**Scenario → test:**
- C1/@n1 → `TrueLayersPage.test.tsx:205` `@n1` ✓（6 项 nav / AI badge / legacy matting）
- C2/@n2 → `TrueLayersPage.test.tsx:220` `@n2` ✓（独立图层行 + 整页套用）
- C3/@n3 → `TrueLayersPage.test.tsx:232,246` + `TrueLayerCanvas.test.tsx:157` ✓（点击追加 / drop 坐标 bite）
- C4/@n4 → `TrueLayersPage.test.tsx:286` `@n4` ✓（保存模板 / 团队占位）
- C5 → `TrueLayersPage.test.tsx:74-203` 既有断言未删未放宽 ✓
- C6/@n5 → 真机证据 JSON + 3 截图 —— **FAIL**（nav 宽 52px、图标无 naturalWidth，详见 B1/B3）
- C7/@n6 → lint ✓ / build ✓ / vitest **BLOCKED**（环境，详见 B4）；TDD 过程无法证伪
- @b1 → **(MISSING)**；@b2 → `TrueLayersPage.test.tsx:277` + `TrueLayerCanvas.test.tsx:178` ✓
- @b3 → **(MISSING)**；@b4 → **(MISSING)**；@b5 → **(MISSING)**

**逐条判定:** C1 PASS · C2 PASS · C3 PASS · C4 PASS · C5 PASS · C6 **FAIL** · C7 **BLOCKED** · @b1 **MISSING** · @b2 PASS · @b3 **MISSING** · @b4 **MISSING** · @b5 **MISSING**

### Blockers

- **B1 — C6 nav 宽度违反契约，且证据断言不真实。** 契约 `docs/specs/template-layer-composition/contract.md:19` 要求 1440/768/375 三断点“nav 保持 56–64px 竖栏”。实现 `frontend/src/pages/TrueLayersPage.css:105-106` 在 `@media (max-width:820px)` 把首列改为 `52px`，导致 768/375 均为 52px。真机证据 `docs/evidence/template-composition-check.json:70,106` 已如实记录 `navBox.w: 52`，却对两个断点判 `pass: true` —— 说明真机脚本未把 56–64px 纳入断言，证据不能证明该场景通过。三张截图的图标/标签实际可见，但宽度硬指标未达成。**这是契约 FAIL，需改 CSS 或经书面修订契约。**

- **B2 — 边界场景 @b1/@b3/@b4/@b5 无测试映射（traceability 核心).** `features.json:12-16` 把它们列为 scenarios，`contract.md:24-29` 定义行为，但两份测试文件中不存在对应用例（Grep `@b1|@b3|@b4|@b5|钳制|clamp|越界` 命中 0）。用户明确要求核查“越界钳制是否真 bite”：`TrueLayersPage.tsx:115-120` 确有 `clamp(v,size,total)=Math.max(0,Math.min(v,Math.max(0,total-size)))`，但无单测、无真机越界 drop 断言（`template-composition-check.json` 三个断点的 drag 坐标恒为 `x:378,y:378`，不触发钳制）—— 回归锁缺失。`@b3` 的 `layers[spec.layerIndex]` 越界靠 JS 返回 `undefined` + `if(!layer)return`（`TrueLayersPage.tsx:130-131`）隐式兜底，`@b4` 的 `loadThumb` catch（`TrueLayersPage.tsx:56`）亦无测试。**每个契约场景必须有测试，缺一个即 blocker。**

- **B3 — 图标 `naturalWidth>0` 未满足，证据替换了验收指标。** 契约 `contract.md:19` 与 `.impeccable.md:20` 明确“图标 `naturalWidth>0`”。实现把 nav 图标从 `<img class="tl-left-icon">` 改为 `<span class="tl-left-icon" role="img" style="maskImage:...">`（`TrueLayersPage.tsx:246-247,325-332,246-248`；CSS `TrueLayersPage.css:17-23`），span 没有 `naturalWidth`，该指标在物理上无法满足。证据 JSON 以 `maskedIcons: 8`（`:23/:59/:95`）替代 `naturalWidth` 断言并判 pass。设计说明 `.impeccable.md:10` 倾向 mask-image 确有原理由（选中态真变蓝），但**偏离未在契约/spec 中书面 justification，且证据改指标冒充通过**。需二选一：保留 `<img>` 并用 filter 着色，或正式修订契约指标并让证据断言与新指标一致。

- **B4 — C7 全量 vitest 绿在本机不可复现（环境 BLOCKED）。** 本机 `node -v` = **v20.16.0**（非任务所述 22.22.2）；vitest 4.1.12 / Vite 8 要求 Node ≥20.19 / ≥22.12。实测 `npm test` 两次均 **21 files failed / 0 tests executed**，报 `Vitest failed to find the runner` 与 `Cannot read properties of undefined (reading 'config')`；`npm run build` 亦带 Node 版本警告（但构建成功）。未能复现宣称的“21 files/171 passed”。**这不是实现断言失败，而是环境不满足；需在 Node ≥20.19/22 下复跑确认 171 passed 才能闭合 C7。**

### Nits

- `TrueLayersPage.tsx:101-103` `setActiveTemplateId(id)` 位于 `if(!imageId||!page||busy)return` 之前：无图时点模板卡会展开图层行但不会套用，UI 状态略不一致。
- `TrueLayersPage.test.tsx:293-295` `@n4` 仅断言 `createTemplate`/`listTemplates` 被调用，未断言 `createTemplate(name, pages)` 的入参形状；`api/client.test.ts` 未补 `createTemplate` 请求体测试（白名单第 7 项“如已存在”）。
- `TrueLayersPage.tsx` 已达 502 行，超 ~400 行 guideline（本轮 +132 行）；`addTemplateLayer` 不设 `busy`，快速连续 drop 会用同一 `doc.revision` 并发 `addLayer`，后端 409 乐观锁兜底但前端会闪“加层失败”。
- 全部新增文件计数约 15 个（7 modified + spec 3 + .impeccable + evidence 4 + 本裁决），严格按“≤12 文件”超限；虽多为白名单强制工件，建议明确“工件不计入微 PR 文件上限”。
- `HANDOFF.md` 未见同步更新（白名单第 12 项要求 TASKS/HANDOFF 文档闭环）；TASKS.md 已更新（`TASKS.md:5-15`）。
- 1440 截图画布区出现内部横向滚动条（zoom 固定 0.7、图宽 756px > 容器），属既有行为，非本轮引入。

### Adversarial findings（diff >200 行 + 触及外部输入，三视角）

- **Skeptic（假设已坏）：** 越界/无 pages/索引负数都依赖 `if(!layer)return`（`TrueLayersPage.tsx:130-131`）与 `?? []`（`:62,267`）隐式兜底，无显式回归测试（见 B2）；`handleDropLayer` 的 `x - layer.width/2` 在图层尺寸 > 页面时经 clamp 归零，逻辑正确但同样无测试；blob/缩略图失败走 `loadThumb` catch（`:56`）静默，符合 @b4 语义但无测试。
- **Architect（是否契合）：** Adapter 模式正确落地 —— HTML5 DnD → `DroppedTemplateLayer` → `onDropLayer` 回调 → `api.addLayer`，`TEMPLATE_LAYER_MIME`/`DroppedTemplateLayer` 定义在边界组件并向页面单向依赖（`TrueLayerCanvas.tsx:8-13,33,111-133`；`TrueLayersPage.tsx:4-5,128-133`），无反向耦合。MIME+kind 双重校验把外部 JSON 限制为“引用已有模板层”，架构上安全。
- **Minimalist（什么可以删）：** `tl-tpl-count`（层数角标）、`tl-open-ai` 工具入口、`tl-tpl-layer-ph/T` 占位均属 C1–C4 合理 UI，未见明显 speculate 抽象；无死代码、无注释掉的实现残留。

**安全边界：** 外部 drop JSON 经精确 MIME + `kind==="template-layer"` + `templateId:string` + `layerIndex:整数` 校验（`TrueLayerCanvas.tsx:118-126`），且只从当前 user 可见的 `templates` 取层（`TrueLayersPage.tsx:130`），无法注入任意图层字段；`POST /api/templates` 有 `Depends(get_current_user)` 与 owner 隔离（`backend/app/api/routes_true_layers.py:147-149`），后端/schema 本轮未改；层名走 React 文本转义、正文走 Konva Text（非 HTML），无 XSS 通道。**未发现安全 gap；但本 diff 触及外部输入与创建端点，按规则应由 `security-reviewer` 做正式复审后方可最终放行。**

### Verdict
- [ ] APPROVED
- [x] **CHANGES REQUESTED**

需修复：B1（nav 52px → 56–64px 或书面改契约）、B2（补 @b1/@b3/@b4/@b5 测试，尤其 @b5 越界钳制回归锁）、B3（图标 naturalWidth 或正式修订指标并让证据一致）、B4（在 Node ≥20.19/22 复跑 171 passed 并留存可复现证据）。安全复审通过后重审。

---

## 复审（模式 A 第二轮）

复审对象：当前未提交改动（`git status` 9 tracked modified + spec/证据工件；分支 `feature/agent-layer-eval`，HEAD `9a7449c`，master 未触碰）。复审环境：`$env:PATH` 前置 `C:\Users\lqq\.workbuddy\binaries\node\versions\22.22.2`（`node -v` = v22.22.2）。逐条对照契约重新判定，并核对新证据与测试是否真 bite。

**Stats:** 9 tracked modified（448 insertions / 23 deletions）+ spec/证据/.impeccable 工件；<3000 行达标。

**Scenario → test（复审）:**
- C1/@n1 → `TrueLayersPage.test.tsx:205` `@n1` ✓（6 项 nav / AI badge / legacy matting；真机 navCount=6、navLabels 六项齐全）
- C2/@n2 → `TrueLayersPage.test.tsx:220` `@n2` ✓（独立图层行 + 整页套用；真机 tplButtons=2、tplLayerRows=3）
- C3/@n3 → `TrueLayersPage.test.tsx:232,246` + `TrueLayerCanvas.test.tsx:158` ✓（点击追加字段断言 + drop 坐标 `x:350,y:270` bite；真机 drop `after>before` 4>3）
- C4/@n4 → `TrueLayersPage.test.tsx:286` `@n4` ✓（保存模板 / 团队占位）
- C5 → `TrueLayersPage.test.tsx:74-203` 既有断言未删未放宽 ✓
- C6/@n5 → 真机证据 JSON + 3 截图 ✓（三断点 navBox.w = 64/56/56；maskedIcons=8；activeIconColor=`rgb(22, 100, 255)`；scrollWidth≤innerWidth；errors=[]；pass=true）
- C7/@n6 → vitest **21 files/175 passed** ✓（Node 22.22.2 本机复跑）· lint(tsc --noEmit) ✓ · build(vite) ✓
- @b1 → `TrueLayersPage.test.tsx:300` ✓（无图 drop → addLayer 未调用）
- @b2 → `TrueLayersPage.test.tsx:277` + `TrueLayerCanvas.test.tsx:181` ✓（非法 MIME/kind 忽略）
- @b3 → `TrueLayersPage.test.tsx:313` ✓（`layerIndex:99` 越界 → addLayer 未调用）
- @b4 → `TrueLayersPage.test.tsx:332` ✓（fetchAssetUrl 拒绝 → 图层行仍渲染）
- @b5 → `TrueLayersPage.test.tsx:343` ✓（clientX/Y=5000 → `{x:780,y:1020}` 精确断言）

**逐条判定（复审）:** C1 PASS · C2 PASS · C3 PASS · C4 PASS · C5 PASS · C6 **PASS** · C7 **PASS** · @b1 PASS · @b2 PASS · @b3 PASS · @b4 PASS · @b5 PASS。11/11 场景全部有测试映射且断言可证伪。

### 首轮 Blocker 闭合核对

- **B1 已闭合。** `TrueLayersPage.css:106` `@media (max-width:820px)` 首列已由 52px 改为 `56px`；真机脚本 `.agent/tmp/design-check.mjs:120` 断言收紧为 `navBox.w >= 56 && navBox.w <= 64`；`docs/evidence/template-composition-check.json` 三断点 `navBox.w` = 64 / 56 / 56，全部 `pass:true`。断言真 bite：若回退 52px，脚本第 120 行即判 false。契约 56–64px 硬指标达成，无需改契约。
- **B2 已闭合。** @b1/@b3/@b4/@b5 四条用例已落 `TrueLayersPage.test.tsx`（:300/:313/:332/:343）。逐条读断言确认 bite：@b1 无图时 drop 后 `addLayer` 未被调用；@b3 `layerIndex:99` 触发 `if(!layer)return`（`TrueLayersPage.tsx:130-131`）后 `addLayer` 未被调用；@b4 `fetchAssetUrl.mockRejectedValueOnce` 后图层行仍渲染“背景”；@b5 越界 drop（clientX/Y=5000）经 `handleDrop` ÷zoom(0.7) → `x-width/2` → `clamp(…,300,1080)=780` / `clamp(…,60,1080)=1020`，断言 `{x:780,y:1020}` 精确锁住钳制。21 passed 本机复现。
- **B3 已闭合。** 偏离已书面 justification 三处齐备：`spec.md:28`（设计说明，援引 `home-visual-upgrade` / L-20261204-1 实测：`<img>+currentColor` 无法真着色）、`contract.md:19`（指标正式改为 `maskImage !== "none"` + 选中项 `backgroundColor === "rgb(22, 100, 255)"`）、`.impeccable.md:20`。证据不再“改指标冒充通过”——契约本身已按新指标修订且理由充分。真机脚本 `:99-101` 断言 `maskedIcons>=6` 与 `activeIconColor === "rgb(22, 100, 255)"`，JSON 三断点 maskedIcons=8、activeIconColor 精确匹配。不是偷偷替换指标，是契约与证据同步修订。
- **B4 已闭合。** 用指定 Node 22.22.2 前置 PATH 复跑：`npm test -- --run` → **21 files / 175 passed**；`npm run lint`（tsc --noEmit）绿；`npm run build`（vite）绿。jest/jsdom act 警告为全仓既有噪音（非本轮引入、不计失败）。C7 环境阻塞解除。

### 安全闸门（A04）核对

`backend/app/core/true_layers.py` 新增 `MAX_LAYERS_PER_PAGE=100`，`update_document` 拒绝 `len(layers)>100`（ValueError→409），`add_layer` 的 z 封顶 `min(max(…)+1, 1000)`；`backend/tests/test_true_layers.py` 新增 2 条回归（100 层再加→409；101 层写入→ValueError）。本机 `test_true_layers.py` 19 passed、后端全量 **308 passed / 1 skipped**。security-reviewer 复审 APPROVED（0 critical / 0 serious / 1 non-blocking moderate：既有 matting z 残留）。外部 drop 仍受精确 MIME + `kind` + `templateId:string` + `layerIndex:整数` 校验（`TrueLayerCanvas.tsx:118-126`），只从当前 user 可见 `templates` 取层（`TrueLayersPage.tsx:130`），无注入通道。安全放行成立。

### Adversarial findings（复审，diff >200 行 + 触及外部输入 + 安全补丁）

- **Skeptic（假设已坏）：** 首轮列出的隐式兜底路径现已逐条被测试覆盖——越界 @b3、无图 @b1、缩略图失败 @b4、坐标钳制 @b5；边界失败都不会抛异常到 UI。z 无限增长（A04）已由 100 层硬上限 + z 钳制在后端堵死并有 409 回归。残余弱 bite（非 blocker）：@b1 实际 drop 在 `tl-canvas-area` 空态宿主（无图时未渲染真画布），@b4 只断言行渲染未断言“无 thrown/无 notice”——见 Nits。
- **Architect（是否契合）：** Adapter 边界与单向依赖未被补丁破坏；A04 补丁落在 `core/true_layers`（领域不变量层）而非路由层，是正确分层（所有写路径都经 `update_document`，一处封堵全局生效）。后端补丁为安全闸门必需的白名单外最小改动，用户已声明 spec 白名单将补记。
- **Minimalist（什么可以删）：** 无新增 speculate 抽象；A04 的 `MAX_LAYERS_PER_PAGE` 常量 + 两处守卫均为 security serious 直接要求，不可删；未发现死代码或注释残留（debug 扫描 0 命中）。

### Nits（复审）

- @b1（`TrueLayersPage.test.tsx:300`）drop 目标是 `tl-canvas-area`（无图时真画布未渲染），未直接命中 `handleDropLayer` 的 `!imageId` 守卫；断言结果正确但 bite 略间接。
- @b4（`:332`）只断言图层行仍渲染，未断言无 notice/无未捕获异常；“静默”语义只验证了一半。
- @n4（`:293-295`）仍未断言 `createTemplate(name, pages)` 入参形状；`api/client.test.ts` 未补 `createTemplate` 请求体（首轮 Nit 延续）。
- `TrueLayersPage.tsx` 502 行仍超 ~400 guideline；`addTemplateLayer` 不设 `busy`，连续 drop 并发 risk 由后端 409 兜底（首轮 Nit 延续）。
- 后端 2 文件属白名单外补丁，spec.md 白名单（`:31-43`）尚未补记；用户已声明“将补记”，本轮不阻但应闭环。
- `HANDOFF.md` 仍未同步；TASKS.md 97–100 仍为 `[ ]` 未勾（文档闭环 Nit 延续）。
- 工件按“全部新增文件”计仍 >12（首轮 Nit 延续）；建议明确工件不计入微 PR 文件上限。

### Verdict（复审）
- [x] **APPROVED — 0 blocker**
- [ ] CHANGES REQUESTED

首轮 4 blocker（B1 nav 宽度 / B2 边界测试缺失 / B3 图标指标 / B4 Node 环境）全部闭合且有可复现证据；安全 A04 已修并经 security-reviewer APPROVED；11/11 契约场景有测试映射且断言可证伪；前端 21 files/175 passed + lint/build 绿、后端 308 passed/1 skipped 本机复现。上述 Nits 为偏好/文档闭环项，不构成合并阻断。**结论：APPROVED，0 blocker。**
