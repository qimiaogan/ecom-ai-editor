# Contract: solid-background

| ID | Given | When | Then |
|---|---|---|---|
| @s1 | 图片 + `solid_color="#FFFFFF"` | 执行 background_replace | 结果背景区像素为 `(255,255,255)`；主体像素与原图逐像素一致 |
| @s2 | `solid_color="red"` 或 `#12G4F5` | 执行 | 抛 `ValueError`，含"HEX"字样；无结果产出 |
| @s3 | 同时传 `solid_color` + `bg_asset_id` | 执行 | 以 solid 为准，不读素材图；meta.mode=="solid" |
| @s4 | 打开换背景工具面板 | 渲染 | 存在 `<input type=color>` 与 HEX 文本框，且值双向同步 |
| @s5 | #RRGGBB / #RGB 两种格式 | 执行 | 都归一化为 RGB tuple；`#ABC` == `#AABBCC` |

## 依赖
- 工具 handler：`backend/app/tools/builtin.py::_background_replace`
- 工具声明：`backend/app/tools/builtin.py::BUILTIN`（新增 ToolParam）
- 前端控件：`frontend/src/components/ParamField.tsx`
- 前端表单：`frontend/src/components/ToolConsole.tsx`
- 测试：`backend/tests/test_solid_background.py`、`frontend/src/components/ParamField.test.tsx`
