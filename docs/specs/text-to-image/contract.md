# text-to-image — Contract

## text-to-image (@s1..@s3, @b1..@b2)
- @s1 Given 调用 text_to_image, When 返回, Then 结果图 + meta.mode=="generate"
- @s2 Given 不传 image_id, When 调用 text_to_image, Then 成功（无需源图）
- @s3 Given 不同 prompt, When 各调用一次, Then 两次结果不同（确定性差异）
- @b1 Given 不传 prompt, When 调用, Then 用默认 prompt 仍成功（不报错）
- @b2 Given 配额=1 且已用 1, When 再调 text_to_image, Then 429
