# P0-3 多主体补选（画布点选，不下载新模型）

## 目标
解决 u2net 漏分割第二只袋鼠的问题：用户在画布上点选漏掉的主体，SAM 把点转成 mask 补进背景区。

## 现实约束与调整
原计划换 BiRefNet/IS-Net，但权重需下载 179MB+，当前网络 20-40 分钟且用户环境已有 u2net + SAM 量化权重。按 YAGNI 调整为**用现有 SAM 点选做多主体补选**，零新依赖，直接解决用户截图里的具体痛点。

## 成功标准 @s1..@s4
- @s1 画布进入"点选补主体"模式后，点击图片记录一个前景点（label=1），画布上显示标记。
- @s2 点选后执行换背景，漏掉的第二只主体被保留（mask 补进主体区）。
- @s3 右键/模式按钮可加背景点（label=0），修正误选。
- @s4 现有 JSON textarea 仍保留（高级用户可精确编辑），与画布点选双向同步。

## 设计
- `BeforeAfterSlider` 加 `pointMode` 与 `points` props；点选模式 onClick 按比例换算坐标 `[x,y,1]`，右键 `[x,y,0]`；渲染小圆点标记。
- `App` 持有 points 数组，传给 ToolConsole 的 `points` 参数（现有 handler 已支持 `points` → `_sam_point_mask`）。
- 点选标记 localStorage 按 image_id 保存，刷新保留。
- 测试：前端点击坐标换算与标记渲染；后端现有 SAM 点选测试已覆盖 handler 路径。
