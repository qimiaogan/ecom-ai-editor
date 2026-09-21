# bg-asset-calibration — Contract

## bg-asset-calibration (@s1..@s3, @b1..@b2)
- @s1 Given 上传背景素材, When 列举, Then 返回 filename / content_type（元信息持久化）
- @s2 Given 素材模式传 blend=0.5, When 执行, Then meta.blend=0.5 且输出与 blend=1.0 不同
- @s3 Given 素材与画布异比例, When 素材模式换背景, Then 输出尺寸 = 画布（自动 cover）
- @b1 Given blend=2.0（越界）, When 执行, Then clamp 为 1.0 仍成功
- @b2 Given 不传 blend, When 执行, Then 默认 1.0（行为不变）
