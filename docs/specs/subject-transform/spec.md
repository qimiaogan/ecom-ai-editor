# P0-2 主体位移/缩放/旋转（subject transform）

## 目标
让换背景后的主体可以移动、缩放、旋转，变换随图层文档持久化、可导出。

## 成功标准 @s1..@s5
- @s1 结果层可拖拽平移，位置实时反映在画布。
- @s2 可缩放（滚轮/手柄）与旋转（手柄），参数有数值回显。
- @s3 变换参数写入服务端 LayerDocument（`transform: {x,y,scale,rotation}`），刷新后保留。
- @s4 导出 PNG 时变换被烘焙进导出图（不是只在屏幕上动）。
- @s5 对比滑杆与图层可见/透明度行为不退化；全量测试绿。

## 设计（模式 B：CSS transform 叠加层，不动 Konva 重构）
- 前端 `BeforeAfterSlider` 增 `onTransformChange`；结果层 `<img>` 包在可拖拽层里，鼠标/触摸拖动改 x/y，手柄改 scale/rotation。
- 变换状态提升到 `App`，按 `result_id` 存 localStorage（刷新保留，不污染 LayerDocument schema 与快照rev）。
- 导出端点 `/api/export/{result_id}` 接受可选 `x/y/scale/rotation` query 参数，服务端用 PIL 对结果图做仿射变换后输出（保证下载图与画布一致）。
- 单元测试覆盖前端交互与后端变换应用；真机验证拖拽 + 导出。

## 权衡
- 不引入 Konva：当前画布依赖 CSS clip 对比滑杆，重构风险高；CSS transform + 服务端烘焙以最小改动满足功能。
- 局限：变换作用于整张结果图（主体+新背景），不是像素级主体分割后单独变换；若要"只动主体"需 P0-3 的 mask 能力。
- 持久化用 localStorage 而非 LayerDocument：避免改 store/models/snapshot 的 revision 链路，降低回归风险；代价是换浏览器/清缓存后变换丢失（已记录 HANDOFF）。
