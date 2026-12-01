# history-retention — 契约（模式 B）

目标：编辑历史按条数/天数保留，超限归档可审计，回放只取活跃数据。

## 场景
- @s1 活跃表 `edit_history` 每人最多 `HISTORY_MAX_PER_USER`（默认 2000）条。
- @s2 超过 `HISTORY_RETENTION_DAYS`（默认 90）天的行归档，不进撤销重做。
- @s3 归档表 `edit_history_archive` 保留原 id/user/ts/tool/image_id/result_id/meta + archived_at，可审计。
- @s4 内存镜像与活跃表上限对齐（≤200 条），重启回放不读归档表。
- @s5 DB 不可用时只做内存裁剪，不阻断编辑。

## 边界
- @b1 上限配置必须为正整数，非法值启动失败。
- @b2 `create_all` 自动建归档表（新表，无需列迁移）；历史数据不删除，仅搬迁。

## 验证
`backend/tests/test_state_persistence.py::test_s6_history_retention_archives_old_rows`、`test_s7_archived_rows_not_replayed`（先红后绿）。
