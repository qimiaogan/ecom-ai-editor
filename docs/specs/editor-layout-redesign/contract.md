# 编辑器布局重构与工具修复 — 契约

## C1 工具修复（@e1）

- 画布上方 5 个按钮（裁剪/水平翻转/垂直翻转/旋转 90°/放大 2x）点击后：
  1. 调 `api.runTool(name, activeId, params)`；
  2. 成功后 `setResultId` + `setToolResultUrl` 生效，`canvas-after` 出现在 DOM；
  3. 画布对比滑杆 `pos` 默认显示结果（100% 或等效：隐藏 before 遮挡）；
  4. toast 提示「{label} 完成」。
- 左侧工具栈 `ToolConsole` 过滤掉 `name in {crop, flip_horizontal, flip_vertical, rotate_90, upscale}` 的工具，避免重复入口。
- 回归测试：`App.test.tsx` 点击画布工具后断言 `canvas-after` 存在；`ToolConsole.test.tsx` 断言工具列表不含 5 个非 AI 工具。

## C2 画布工具条（@e2）

- `.workspace-toolbar .canvas-actions` 始终显示 5 个非 AI 工具按钮，disabled 状态与 `activeId` 绑定。
- 左侧工具区标题由「工具箱」改为「AI 工具」，只列 AI 驱动工具。
- 回归测试：画布工具条 5 个 aria-label 存在；UI 测试断言左侧不含「水平翻转」按钮。

## C3 右侧 AI 对话面板（@e3）

- inspector tab 增加「AI 对话」（`data-testid="inspector-ai-tab"`）。
- 面板含：输入框（描述需求）、工具选择（默认 background_replace）、执行按钮、结果/历史列表。
- 执行时复用 `api.runTool` 或 `streamBackgroundReplace`，结果写回画布 `resultId`。
- 空状态文案类似「输入描述，直接修当前画布」。
- 回归测试：切到 AI tab、输入描述、点击执行后 `onResult` 被调用。

## C4 素材/模板面板（@e4）

- inspector tab 增加「素材」「模板」。
- 素材面板列出 `api.listBgAssets()` / CMS materials，点击作为「一个图层」加到当前画布（通过 `runTool` 或 layer doc）。
- 模板面板列出 `HOME_TEMPLATES`，点击套用其 prompt 与图层组合到画布。
- 回归测试：素材项点击触发加入图层；模板项点击触发套用。

## C5 图层=页面心智（@e5）

- 图层面板标题改为「页面图层」，显示当前页面（画布）与图层栈；每个图层有选中/可见/透明度。
- 模板套用后，图层栈出现多个独立图层行（沿用现有 LayerDocument）。
- 回归测试：图层行数≥2 时每行可单独设置可见性。

## C6 验证

- TDD：先写失败测试再修。
- 前端 vitest 全量绿、lint/build 绿、后端 pytest 绿、真机三断点无溢出、console 0 错误。
- 真机验证：上传图片→点击 5 个工具→画布显示结果；AI 面板/素材/模板 tab 可切换。
- judge 模式 A 评审通过。
