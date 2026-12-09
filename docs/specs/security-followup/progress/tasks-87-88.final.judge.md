## 终审：tasks 87/88 的 B3/B4 修复核对（第三轮 / 最终）

**Stats:** 8 改 + 1 新测试 = 9 代码文件，~204+/17-。≤12 文件、<3000 行 ✓。分支 `feature/agent-layer-eval`，master 未动。实跑：专项 `test_owner_strict_prod.py` 8 passed、全量 306 passed/1 skipped（与用户证据一致）。

**Scenario → test（本轮变化）:**
- 88 B3 marker 命中跨 worker 镜像重灌 → `test_owner_strict_prod.py:124-135` `test_backfill_runs_once_per_database`：`_OWNERS.clear()` 后命中 marker，断言 `img-legacy` 被重灌为 alice ✓（真 bite）
- 88 B4 完成标记短路守卫 → 同测试 `:128-133`：后插 `img-after-migration`，二次回填断言其未被回填 ✓（真 bite；删 marker 早退则此行被回填，测试必红）

### Blockers
- 无。

### 已确认消除
- **B3 消除。** `store.py:261-269` 新增 `_reload_owners_from_db()`（独立 session 全量重灌 `_OWNERS`），在三条 `return 0` 路径均调用：marker 命中 `:285-287`、IntegrityError `:315-318`、其他异常 `:319-322`。`_load_state_from_db()` 只在 import 跑一次（`store.py:821`），早于回填（`db.py:64-65`），故跳过的 worker 靠此重灌补齐；marker 与 new_rows 同事务提交（`:295-296`），marker 可见即 owner 行已提交，重灌读得到。嵌套 session（marker 分支在 `with session_scope()` 内调 reload）仅为读，无死锁/锁升级风险。
- **B4 消除。** 守卫测试从"数 session_scope 调用次数（恒为 1，假 bite）"改为"后插权威行 + 二次回填断言未回填"；同时其 `:134` 旧 key 重灌断言 bite 了 B3 的 marker 重灌分支。一测双 bite。
- 其余 diff（`config.py:141-143` 强制 prod strict、`routes_tools.py:97` 改 `owner_allowed`、`.env.example` 注释同步）与上轮一致，无回归。

### Nits
- `store.py:261-269` `_reload_owners_from_db()` 与 `_load_state_from_db()` 的 ResourceOwner 灌入段重复（两处，未到 rule of three），可后续抽取；不阻断。
- IntegrityError / Exception 两条分支的 `_reload_owners_from_db()` 调用无独立 bite 测试（4 线程 `test_backfill_is_concurrency_safe` 共享 `_OWNERS`，覆盖不到跨进程分歧）；但二者与 marker 分支共用同一函数，后者已被 bite 测试验证，且生产最常见的逐 worker 启动场景即 marker 命中，故不阻断。

### Verdict
- [x] APPROVED
- [ ] CHANGES REQUESTED

B3 三条 return 0 路径均补镜像重灌、B4 守卫改为真 bite，核心跨 worker 场景有回归保护；全量绿。准予合并。
