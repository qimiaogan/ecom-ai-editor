# Contract: subject-transform

| ID | Given | When | Then |
|---|---|---|---|
| @s1 | 有结果图 | 拖拽结果层 | transform.x/y 更新，画布实时位移 |
| @s2 | 有结果图 | 缩放/旋转手柄操作 | scale/rotation 更新，有数值回显 |
| @s3 | 调整变换后刷新页面 | 重新加载 | 变换参数从 localStorage（按 result_id）恢复 |
| @s4 | 变换 x=50,y=-20,scale=1.2,rotation=15 | 导出 PNG | 后端用变换参数烘焙，下载图与画布一致 |
| @s5 | 拖拽/缩放/旋转 | 对比滑杆与图层显隐 | 原有行为不退化 |

## 依赖
- 前端：`BeforeAfterSlider.tsx`、`App.tsx`、`LayerPanel.tsx`、`api/client.ts`
- 后端：`app/api/routes_layers.py`（LayerDocument schema）、`app/api/routes_export.py`（变换烘焙）
- 测试：`frontend/src/components/BeforeAfterSlider.test.tsx`、`backend/tests/test_transform_export.py`
