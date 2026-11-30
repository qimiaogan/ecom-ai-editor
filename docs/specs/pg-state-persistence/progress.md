# pg-state-persistence — Progress

## 场景 → 测试映射

测试文件：`backend/tests/test_state_persistence.py`（临时 SQLite，`importlib.reload(store)` 模拟重启）

| 场景 | 测试函数 | 断言要点 |
|---|---|---|
| @s1 | `test_s1_owner_survives_restart` | reload 后 `owner_of` 仍为 alice；`resource_owner` 表有行 |
| @s2 | `test_s2_quota_survives_session_and_resets_next_day` | reload 后剩余 1；改 DB `day` 后恢复满额 |
| @s3 | `test_s3_asset_meta_survives_restart` | reload 后 owner 与 asset_meta 行；元信息回显正确 |
| @s4 | `test_s4_cross_user_404_semantics_unchanged` | 越权删除 False；他人用素材 404、本人 200 |
| @b1 | `test_b1_batch_429_semantics_unchanged` | 批量超额 429，重启后仍为 0 |
| @b2 | `test_b2_db_unavailable_falls_back_to_memory` | DB 抛错后 owner/配额仍按内存语义工作 |
| @b3 | `test_b3_no_overissue_on_contended_quota`、`test_b3_concurrent_consume_uses_row_lock` | 串行争用 `[True,False,False]` + **8 线程真并发仅 1 次成功**；静态守卫断言 `with_for_update` 存在（删掉行锁测试必红） |

## 评审整改（2026-11-30）

- judge 指出原 @b3 是串行 list 推导，不是真并发：已补 8 线程 `threading.Barrier` 并发测试 + 行锁静态守卫。
- security 指出 `_QUOTA_FRESH` 的 check-then-act 在多请求并发下可重复清零：`consume_quota` 整体纳入 `_QUOTA_LOCK`（同进程串行），跨进程由 PG `FOR UPDATE` 保证。
- security 指出导出端点 IDOR 与 SSE 配额旁路：已在 `routes_edit.py` / `routes_export.py` 修复，回归测试见 `tests/test_edit_quota.py`、`tests/test_export_authz.py`。

## 全量测试结果

- `python -m pytest -q` → **90 passed, 2 warnings**（79 → 86 → 加安全回归 3 + 并发 1）。
- ruff 未安装，替代检查 `compileall` 通过；IDE diagnostics 0 error / 0 warning。

## 未决风险

- DB 故障降级为内存计数时，多进程各持一份配额（生产建议 fail-closed 或改 Redis 原子计数）；已在 P5 部署文档列为生产约束。
- owner 写入失败时旧资源可能回到"未记录"兼容状态；生产需回填 + 严格模式。
- 编辑历史仍为进程内存（三表范围外）。
