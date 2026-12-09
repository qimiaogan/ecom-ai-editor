## Judge: editor-right-ai-layout（任务 89–92，@s1..@s5）

**Stats:** 代码 9 files（TASKS.md + 8 frontend），+137/−37；另新增 3 spec 工件 + 7 证据文件。全部改动落在 features.json 白名单内，master 未动。

**Scenario → test:**
- @s1 → `LayerPanel.test.tsx`「@s1 无图片时…」✓ + `App.test.tsx`「首屏无图片时…」✓
- @s2 → `LayerPanel.test.tsx`「@s2 透明度滑块…」✓
- @s3 → `TrueLayersPage.test.tsx`「@s3 AI 助手在右侧 tab…」✓ +「@t6」改判 ✓
- @s4 → `TrueLayersPage.test.tsx`「@s4 左侧为一排图标按钮…」✓
- @s5 → 真机 `layout-check.json` 六组全 pass + 截图 ✓（vitest/lint/build 依据实施者证据，见末尾说明）

### 逐条裁决
- **C1 PASS** — `LayerPanel.tsx:90` 新增 `hasImage`（默认 true 向后兼容）；`:236` `!hasImage` 渲染 `.lp-empty`「上传图片后显示图层」，`:242` `hasImage && order.map` 门控所有图层行（含 BASE 与历史层）。`EditorPage.tsx:455` 传 `Boolean(activeId && images.length)`，判据与 spec S1 一致。真机 editor 1440/768/375 全部 `layerRows:0 / layerEmpty:true / emptyText:"上传图片后显示图层"`，`layout-editor-1440.png` 目视确认无残留行。老测试 `App.test.tsx:266-271` 为**合规改判**：contract C1:7 明确要求"空态断言改为无图层行 + 空态文案，不得删除测试"，新断言（无 `layer-rh1`、无「背景图层」、有 `layer-panel-empty`）比原断言更强，非放宽迁就 bug；测试数 155→159 未删。
- **C2 PASS** — `LayerPanel.tsx` 新增可见 `<span class="lp-opacity-label">透明度 {n}%</span>`，`aria-label="透明度"` 保留；visible checkbox `title="显示/隐藏图层"`、lock 按钮 `aria-label/title=锁定图层|解锁图层`、up 按钮 `aria-label/title="上移一层"` 齐备。`app.css` 补 `.lp-empty/.lp-opacity` 样式。测试断言 `/透明度\s*\d+%/` 长度 3、title/aria-label 含中文，均 bite。
- **C3 PASS** — `TrueLayersPage.tsx:7` LeftTab 删 `ai`；新增 RightTab，`rightTab` 默认 `ai`；`:292` 右栏顶部三 tab（`tl-right-tab-ai|pages|layers`）；AI 内容（`:297` `tl-ai-prompt`、`:305` `tl-ai-run`）迁入右栏且 data-testid 不变；左栏 `ai` 入口移除。页面/图层内容在各自 hidden 容器内、testid 保留。真机 design 三断点 `rightTabs=["AI 助手","页面","图层"]`、`aiPrompt:true`、`rightTabAiSelected:"true"`。
- **C4 PASS** — 左栏四项 `tl-left-{templates,assets,text,matting}` 保留，`<img class="tl-left-icon">` + 中文短标签；4 个 SVG 均在 `public/icons/` 实存、无新增依赖；`leftTab` 默认 `templates`；`@t6` 按 contract C4:22 改判。
- **C5 PASS（附 nit）** — 六组真机 `pass:true`、`errors:[]`、375 下 `scrollWidth 360 ≤ innerWidth 375`（无横向溢出）；三断点截图目视与羚珑范式一致。窄屏抽屉（`TrueLayersPage.css` 820px 转 fixed 抽屉 + `.tl-panel-toggle`，480px topbar wrap + notice 隐藏）真机 768/375 均点开后 AI 可见，旧「右栏 display:none 致 AI 不可见」已消除。

### Blockers
- 无。

### Nits
- `docs/specs/editor-right-ai-layout/contract.md:26` 要求截图 `editor-right-ai-*.png`，实产物为 `layout-{editor,design}-{w}.png`（证据齐全、命名统一，仅与契约 glob 不符）。建议重命名或回写契约。
- `scripts/visual_check.mjs:252` `editorOk` 仍含 `render.layerRows >= 1`，与新空态契约（layerRows=0）冲突：用该脚本跑空态 `/editor` 会误报失败。本次改用专用脚本（contract 允许），但专用脚本未落盘 `scripts/`，`layout-check.json` 不可复现。建议同步脚本或归档。
- `TrueLayersPage.test.tsx` @s3：`rightTab` 默认 `ai`，点击 ai tab 为 no-op，未真正验证 tab 切换（三 tab 内容用 `hidden` 同驻 DOM）。建议补「切到 pages 后 AI 区 hidden / 切回 ai 后可见」断言。
- `layout-check.json` isvg 中 `text-to-image.svg`/`matting.svg` 的 `w=150`（另两个 18），疑为测 naturalWidth；截图目视左栏小图标、无溢出。建议核实尺寸口径与图标语义（素材复用 `space.svg`）。
- C2 真机证据缺口：editor 三组 `opacityLabels:[]`（空态无图层行），透明度可见百分比仅单测覆盖。建议补一张有图状态真机截图。

### 裁决依据说明
本轮为只读评审，代码/测试/证据均逐行核对；`vitest 20 files/159 passed`、tsc/lint 净、build 成功依据实施者提交的证据（本机 Windows shell 环境限制，未独立重跑）。真机 `layout-check.json` 与 6 张截图实体存在且自洽，已目视核对。上述 nits 不阻断合并。

### Verdict
- [x] APPROVED   - [ ] CHANGES REQUESTED
