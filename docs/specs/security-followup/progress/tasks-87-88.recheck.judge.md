## 复审：tasks 87/88 的 B1/B2 修复核对（第二轮）

**Stats:** 工作区 diff 8 改 + 1 新测试 = 9 代码文件（+2 evidence、+progress），~298+/17-。≤12 文件、<3000 行 ✓。分支 `feature/agent-layer-eval`，master 未动。后端 8/8 本文件通过（实跑），用户报全量 306 passed/1 skipped。

**Scenario → test（本轮变化）:**
- 88 回填 5 类权威源（archive / snapshot）→ `test_owner_strict_prod.py:65-76` fixture 补造 + `:89-101` 内存+落库双断言 ✓（B1 消除）
- 88 B2 一次性 marker / 批量事务 → `:123-136` `test_backfill_runs_once_per_database`（守卫不 bite，见 B4）
- 88 幂等 / 并发 → `:104-111` / `:114-120` ✓（4 线程实跑通过）

### 已确认消除 / 不成立
- **B1 消除。** fixture 造 `EditHistoryArchive`(bob: img-archived / res-archived) 与 `LayerSnapshot`(bob: img-snapshot)，`:89-101` 对 7 个 key 逐一断言 `owner_of`/`asset_owner` 且落库。`store.py:278-279` / `:287-288` 两条 query 写错即失败，真 bite。
- **B2 代码层消除。** `store.py:258` 完成标记 `__owner_backfill_v1__` 落 `resource_owner` 哨兵行，`:273-274` 命中即跳过，`:281/289/291` `yield_per(500)` 分批，`:299-300` 单事务 `add_all` + 标记，`:301-307` IntegrityError 整批回滚。逐 key 事务与每次全表扫描均已去掉。
- **"标记 key 被误当资源 owner" 不成立。** 全量 grep：`_OWNERS` 仅 `list_assets`(`store.py:420-422`) 以 `bg-asset:` 前缀枚举，哨兵 key 不匹配；无其它把 `resource_owner` 全表当资源读的路径。
- **"迁移失败后永久跳过" 不成立。** 标记与 `new_rows` 同一 `session_scope` 事务，commit/rollback 原子；失败时标记一并回滚，下次启动重试。

### Blockers
- **B3（新，主阻断）多 worker 首次迁移后内存镜像不一致，prod 严格模式下误拒绝历史资源。** `store.py:273-274` marker 命中直接 `return 0`、`:301-307` 并发冲突/异常 `return 0`，两条路径都不把已落库的 owner 同步进本进程 `_OWNERS`；而 `_load_state_from_db()` 只在 import 跑一次（`store.py:806`），早于 `init_db()` 内的回填（`db.py:64-65`、`main.py:19-27` 每个 worker 各跑一次 lifespan）。结果：多 worker 首次并发迁移只有获胜 worker 的 `_OWNERS` 得到回填；其余 worker（含"import 早于他人 commit、marker 命中跳过"者）内存缺这些 key，`owner_strict=True`（`config.py:141` 强制）下把本人历史资源判为无归属 → 404/False，直到该 worker 重启。`test_owner_strict_prod.py:114-120` 的 4 线程共享同一 `_OWNERS`，覆盖不到跨进程分歧。需：skip/conflict 路径同步 DB 已回填 owner 到内存（或重放 `_load_state_from_db`），并补"另一进程已回填、本进程内存为空时命中 marker"的回归测试。
- **B4（次阻断）B2 守卫测试不 bite。** `test_owner_strict_prod.py:123-136` 以 monkeypatch 后 `session_scope` 调用次数 `<= 1` 断言"不再全表扫描"，但整个 backfill 本来就只用一个 `session_scope`（`store.py:272`）；删掉 `:273-274` 早退后第二次调用仍返回 0（`existing` 全命中或重复插标记触发 IntegrityError→0），计数恒为 1，测试照样绿。应改为：首次回填后往权威表新增一行，第二次回填断言该新 key 未被回填（证明 marker 短路）；或用 SQLAlchemy `before_cursor_execute` 断言第二次对 `edit_history` 等 SELECT 次数为 0。

### Nits
- `store.py:295/297` `_OWNERS.get(key, owner)` 让内存值覆盖权威表 owner（幂等测试 `:104-111` 固化"内存优先"）；与 B3 叠加时，若某 worker 内存陈旧又走回填，可能把陈旧 owner 写库。修 B3 后一并复核。

### Verdict
- [ ] APPROVED
- [x] CHANGES REQUESTED

B1 已消除、B2 代码层已修；剩余 B3（多 worker 内存不一致，主阻断）与 B4（B2 守卫测试不 bite）。"标记 key 污染" / "迁移失败永久跳过" 经核对不成立。修后复审。
