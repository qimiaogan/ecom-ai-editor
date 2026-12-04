# P0-1 纯色背景模式（solid background）

## 目标
让「换背景」支持直接指定纯色（HEX），不调用模型；对标 Adobe Firefly / Photoroom 的"纯色替换背景"。

## 成功标准
- `@s1` 传 `solid_color="#FFFFFF"` 时背景为指定纯色，主体像素严格保留。
- `@s2` HEX 非法（如 `"red"`、长度错误）返回校验错误，不静默降级。
- `@s3` `solid_color` 与 `bg_asset_id` / `prompt` 互斥，优先顺序 solid > asset > prompt。
- `@s4` 前端可在工具面板直观选色（color input + HEX 文本），预览同步。
- `@s5` 全量 pytest + vitest 绿，真机出图无光晕、可导出。

## 设计
- 后端 `background_replace` 新增 `solid_color: str`（可选，`#RRGGBB` / `#RGB`）。
- `_background_replace` 在素材分支之前插入 solid 分支：构造纯色 canvas，走与素材相同的 alpha 合成（`composite_over`），Poisson 只留给模型模式。
- 前端 `ParamField` 新增 `color` 类型（`<input type=color>` + HEX 文本框）；`ToolConsole` 把 `solid_color` 放入换背景主参数区（非高级折叠），与素材下拉互斥 UI 提示。
- 互斥校验在后端 handler 完成（系统边界），非法 HEX 抛 `ValueError` 由 API 转 400。
