# Contract: editor-right-ai-layout

## C1 空状态图层判据（@s1）
- `LayerPanel` 新增可选 prop `hasImage: boolean`（由 `EditorPage` 传入 `Boolean(activeId && images.length)`，或等价判据）。
- 当 `hasImage === false` 时：`.lp-list` 不渲染任何 `data-testid^="layer-"` 行（包括 `BASE` 背景层与历史结果层）；显示 `.lp-empty` 空态文案「上传图片后显示图层」。
- 当 `hasImage === true`：行为与现状一致（背景层 + 历史结果层 + 撤销/重做 + localStorage/服务端文档）。
- 既有测试 `App.test.tsx`「首屏展示图层面板（含撤销/重做）」须按新契约改判（空态断言改为无图层行 + 空态文案），不得删除测试。

## C2 透明度可见说明（@s2）
- `LayerPanel` 图层行透明度 `<input type="range">` 前/后新增可见 `<span class="lp-opacity-label">透明度 {n}%</span>`；`aria-label="透明度"` 保留。
- 可见 checkbox 加 `title="显示/隐藏图层"`，锁定按钮加 `aria-label="锁定图层/解锁图层"`，上移按钮加 `aria-label="上移一层"`。

## C3 /design 右栏 AI（@s3）
- `TrueLayersPage` 右侧 `.tl-right` 顶部新增一排 tab 按钮：`AI 助手 / 页面 / 图层`（`data-testid="tl-right-tab-ai|pages|layers"`），默认选中 `ai`（用户明确要 AI 在右侧可见）。
- 原左侧 AI 内容面板（`tl-ai-prompt` / `tl-ai-run` / 提示文案）迁入右侧 tab 内容区，**保留 data-testid 不变**。
- 左侧导航栏移除 `ai` 入口按钮（`tl-left-ai` 不再渲染）；左侧面板首项改为 `templates`。
- 右侧页面/图层内容在对应 tab 下渲染，保留 `tl-page-*` / `tl-layers` / `tl-layer-*` / `tl-prop-*` 等 data-testid。

## C4 左栏图标收纳（@s4）
- `TrueLayersPage` 左栏按钮保留 `tl-left-{templates|assets|text|matting}` data-testid，每项显示本地图标 + 中文短标签（模板/素材/文字/抠图）。
- 图标复用项目已有 `frontend/public/icons/` 下 SVG（通过 `<img src>` 或 CSS mask），不新增依赖。
- `leftTab` 默认值改为 `templates`；既有测试中 `tl-left-ai` 的点击断言改为右侧 `tl-right-tab-ai` + 右栏 AI 面板断言。

## C5 验证（@s5）
- 前端 `npm test` 全绿、`npm run lint`（tsc）通过、`npm run build` 通过。
- 真机 `scripts/visual_check.mjs`（或专用 CDP 脚本）1440/768/375 打开 `/editor` 与 `/design`：console 0 error、无横向溢出、关键 data-testid 存在、截图 `docs/evidence/editor-right-ai-*.png`。
- judge 对照本 contract 逐条裁决；无 blocker 方可提交。
