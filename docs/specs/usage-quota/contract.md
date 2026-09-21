# usage-quota — Contract

## usage-quota (@s1..@s4, @b1..@b2)
- @s1 Given 新用户无配额记录, When 查询剩余配额, Then = `quota_daily`（默认 100）
- @s2 Given 用户剩余 100, When 执行一次工具, Then 剩余 = 99
- @s3 Given 用户剩余 = 0, When 再执行工具, Then 429「今日配额已用尽」
- @s4 Given 用户配额记录日期 ≠ 今日, When 查询剩余, Then 重置为 `quota_daily`
- @b1 Given 批量 N 张图, When 执行批量, Then 消耗 N 单位配额（剩余 - N）
- @b2 Given 配置 `quota_daily = 0`, When 首次执行, Then 429「今日配额已用尽」
