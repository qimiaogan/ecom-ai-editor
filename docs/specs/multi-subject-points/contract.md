# Contract: multi-subject-points

| ID | Given | When | Then |
|---|---|---|---|
| @s1 | 有原图、开启点选模式 | 画布左键点击 | points 增 `[x,y,1]`，画布显示前景标记 |
| @s2 | 点选了漏掉的第二只袋鼠 | 执行换背景 | 第二只袋鼠不被换成背景（SAM mask 补选生效） |
| @s3 | 点选模式 | 右键点击 | points 增 `[x,y,0]` 背景点 |
| @s4 | 画布点选后 | 查看高级参数 | `points` textarea 显示对应 JSON（双向同步） |

## 依赖
- 前端：`BeforeAfterSlider.tsx`、`App.tsx`、`ToolConsole.tsx`
- 后端：现有 `segment.point_mask` / `builtin._build_mask`（points 路径已实现，不改）
- 测试：`frontend/src/components/BeforeAfterSlider.test.tsx`
