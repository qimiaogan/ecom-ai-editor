# session-history-audit — Contract

## session-history-audit (@s1..@s4, @b1..@b2)
- @s1 Given 用户执行一次工具, When 查历史, Then 含 1 条（tool/result_id/image_id 齐全）
- @s2 Given demo 与 alice 各执行, When demo 查历史, Then 仅本人记录（不含 alice）
- @s3 Given 多次执行, When 查历史, Then 最新在前（倒序）
- @s4 Given demo 的结果图, When alice 取该 result, Then 404（IDOR）
- @b1 Given limit=2 且历史有 5 条, When 查历史, Then 返回 2 条
- @b2 Given 用户从未执行, When 查历史, Then 返回空列表
