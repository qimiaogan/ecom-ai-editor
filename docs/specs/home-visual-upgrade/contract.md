# 首页视觉升级 — 契约（用户已批准）

> 批准时间：2026-12-09。任务 65–71，场景 @v1..@v7。

## C1 工具卡（@v1）

- `HomePage.tsx` 的 `TOOL_CARDS` 每项增加 `subtitle`、`tone`、`icon`，`href` 仍为 `/editor?tool=<真实id>`，顺序与 id 不变：
  `matting/deliver/text_to_image/erase/adjust/outpaint`。
- 每张卡渲染：主题色底（低饱和，非纯白）、32–40px 本地 SVG 图标、主标题、`subtitle` 副标题。
- 卡面 hover 有抬升 + 阴影反馈；CSS 用 `.hp-tool-card--<tone>` 或 data 属性暴露主题，便于测试断言。
- 6 张 SVG 仍在 `frontend/public/icons/tools/`，无 `<script>`、无外链、无事件处理器。

## C2 Hero 视觉锚点（@v2）

- 首屏 Hero 区域在标题/按钮之外，增加一张示例商品图或可视作的拖拽提示区，占据原大片留白。
- 上传按钮（链接）仍可用，`data-testid="home-upload-zone"` 内不得丢失上传入口。
- 375 / 768 下 Hero 不溢出、不出现横向滚动；示例图可降级为紧凑布局但不消失。

## C3 素材网格（@v3）

- `.hp-template-grid` 在 ≥1440 视口为 4 列，12 张素材排成 4+4+4 尾行填满。
- 响应式断点：≥1440 4 列；1024–1439 3 列；768–1023 2 列；<768 1–2 列（保持现有可点尺寸）。
- 仍使用 `frontend/public/templates-real/thumbs/*.webp` 516px 缩略图。
- `visual_check.mjs` 采集首行卡片数并断言 1440 下为 4（防回退到 5 列）。

## C4 侧栏图标（@v4）

- 5 项导航各有一个 16–18px 本地 SVG 图标，位于文字左侧；选中项图标随文字变蓝。
- 图标文件放 `frontend/public/icons/nav/`，无脚本/外链。
- 导航文案与 href 不变。

## C5 字号层级与文案（@v5）

- 桌面：h1 28–32px、h2 20px、正文 14px、辅助文字 12px；辅助文字对比度不低于 4.5:1（或至少不再明显发灰）。
- 搜索占位符、区块提示等面向卖家的文案去掉「灵感」等 C 端词，改为「模板」「素材」等 B 端用词。

## C6 品牌标识（@v6）

- 顶栏 logo 由「RB 蓝方块」升级为自有 SVG 标识（建议：圆角方块 + 魔法棒/涟漪元素，呼应 AI 修图），与 RetouchBench 文字锁定。
- 顶栏高度与布局不变；标识加 `data-testid="brand-mark"` 便于真机断言。

## C7 测试与验证（@v7）

- `HomePage.test.tsx` 对 @v1/@v3/@v4/@v5/@v6 有真断言（不是快照）。
- `visual_check.mjs` 对首行 4 卡、侧栏图标、品牌标识有真机几何/DOM 断言。
- 前端 vitest 全量绿、lint/build 绿、后端 pytest 绿、脚本单测绿。
- 真机 375/768/1440 三断点截图 + 与羚珑截图并排目视核对（不只看 getBoundingClientRect）。
- 模式 A 过 judge；`HANDOFF.md` / `TASKS.md` 更新；本地提交（不 push）。
