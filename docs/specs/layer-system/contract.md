# layer-system — 契约（模式 B + ui-designer 出稿复核）

目标：对齐参照项目，提供图层树（可见/锁定/顺序/透明度）与基于编辑历史的撤销重做，刷新后恢复。

## 场景
- @s1 图层树列出背景图层 + 每条编辑结果，点击结果图层切换画布结果（走 `GET /api/results/{id}`）。
- @s2 每行可切可见、锁定、改透明度、上移（背景层固定最底）；状态写 `localStorage:retouch.layers`，刷新恢复。
- @s3 撤销/重做按钮按历史顺序前后切换结果，首尾禁用。
- @s4 新编辑结果入历史后自动补进图层树（useEffect 合并，不依赖 useState 初始值）。
- @s5 图层属性变化通知画布。
- @s6 当前结果层的可见性/透明度实际作用于 `BeforeAfterSlider` 的结果层（隐藏时不渲染，透明度换算为 CSS opacity）。
- @s7 375/768 单列响应式布局（侧栏全宽、画布下移），1440 双列。

## 边界
- @b1 锁定的图层透明度控件禁用。
- @b2 拖拽/下移/图层属性入操作历史不在本轮范围（ui-designer 复核留项）；撤销重做只切换结果，不改属性。

## 设计稿（ui-designer 复核，2026-12-01）
```
┌ 图层 ─────────────────────┐
│ [撤销][重做]              │
│ 背景图层  ☑ 可见 🔓 ──●── 100 ↑禁 │
│ adjust-1  ☑ 可见 🔒 ──●──  40 ↑  │
└──────────────────────────┘
```
行内顺序：名称 → 可见 → 锁定 → 透明度 → 上移；active 蓝边 + `#f0f7ff`。窄屏侧栏 `max-height:46vh` 可滚动。

## 验证
- 前端 vitest **25 passed**（`LayerPanel.test.tsx` 6、`BeforeAfterSlider.test.tsx` 2）、`npm run build` 通过。
- CDP 真机（Node 22 + Chrome）：375/768/1440 三断点 `pass=true`、`.lp-row` 存在、控制台错误 0；证据 `docs/evidence/visual-layers{,-375,-768}.png`。
- ui-designer 指出的「新结果不进树」「图层不改画面」「窄屏内容被挤成 75px」均已修复并有回归。
