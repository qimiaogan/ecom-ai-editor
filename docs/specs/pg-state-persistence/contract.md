# pg-state-persistence — Contract

> 目标：把进程内存中的归属 / 配额 / 素材元信息落到 PostgreSQL，重启后回放；
> 不改动 `store.py` 对外函数签名，不改变既有越权 404 / 超额 429 语义。

状态：implemented（待 judge / security-reviewer 评审）

## 范围与非目标

- 持久化范围：`resource_owner(key, owner)`、`quota_usage(user, day, count, daily_limit)`、
  `asset_meta(asset_id, filename, content_type, owner)` 三张 ORM 表，由 `db.init_db()` 建表。
- 非目标：图片字节仍由 MinIO + 内存缓存承载；编辑历史 `_HISTORY` 仍为进程内存，本次不涉及新表。
- 降级：DB 不可用时只记日志并降级内存；测试环境必须断言 DB 行真实落库。
- `store.py` 对外函数（`put_bytes` / `get_bytes` / `put_image` / `get_image` / `owner_of` /
  `put_asset` / `get_asset_image` / `asset_owner` / `delete_asset` / `list_assets` /
  `remaining_quota` / `consume_quota` / `log_edit` / `list_history` / `result_owner`）签名不变。

## 场景 @s1..@s4

- **@s1** Given owner 已随资源写入, When 清空模块级内存缓存并重新导入 store（等价进程重启）,
  Then `owner_of` / `asset_owner` 仍返回原 owner，且 `resource_owner` 表存在对应行。
- **@s2** Given 用户当日已消耗配额, When 跨会话重启后查询, Then 剩余配额保持；
  Given 持久化记录的日期 ≠ 今日, When 查询, Then 重置为 `quota_daily`。
- **@s3** Given 上传素材时带 filename / content_type, When 重启后列举或直查表,
  Then 元信息与 owner 从 DB 恢复，`list_assets` 返回原 filename / content_type。
- **@s4** Given alice 的素材, When bob 以该素材执行换背景或尝试删除,
  Then 接口统一 404 / `delete_asset` 返回 False，`owner_of` 归属不变（与"不存在"统一，防 IDOR 探测）。

## 边界 @b1..@b3

- **@b1** Given 批量 N 张图导致超额, When 执行批量, Then 返回 429「今日配额已用尽」，
  且耗尽状态跨重启保留（消耗 N 单位语义不变）。
- **@b2** Given DB 不可用（session 获取抛错）, When 写 owner / 消耗配额, Then 降级内存，
  `owner_of` 与 `remaining_quota` 的内存语义不变，仅记录告警日志。
- **@b3** Given 同一用户同一天配额上限为 1, When 连续/并发争用 3 次,
  Then 仅 1 次成功，DB 计数不超过上限（事务内 `FOR UPDATE` 锁行后递增）。

## 配额语义补充

- 内存镜像在模块导入时由 DB 回放；镜像中没有当日记录即"以 0 起算"（新用户或显式清除缓存）。
- `daily_limit` 记录写入时上限；上限变更视为新配额周期，重新计算当日用量。
- PG 下用行锁保证原子；SQLite 测试为串行路径，行为一致。

## 安全约束

- 全部走 SQLAlchemy ORM / 参数化查询，禁止字符串拼接 SQL。
- IDOR 防护继续复用 `owner_of`，未记录 owner 仍向后兼容放行（既有语义，不在本次变更）。
- DB URL / 凭据只从配置环境变量读取，源码无硬编码密钥。

OWASP 自检：已检查 A01–A10；问题：无新增风险（A01 owner 隔离沿用并加测、A03 全参数化查询、A04 配额原子防超发）；
不确定项：编辑历史仍在内存、崩溃窗口内最后一次写可能丢失，需主会话 judge / security-reviewer 复核。
