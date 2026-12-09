## Judge: 待办 87 连续拖拽笔刷 + 88 生产 owner 严格/历史回填（@s1 + owner-strict/回填）

**Stats:** 8 modified + 1 new test = 9 代码文件（+2 evidence），~298 insertions / 17 deletions。≤12 文件、<3000 行 ✓。分支 `feature/agent-layer-eval`，master 未动。87+88 两个 mini-feature 合一个 diff（用户本轮授权合并评审），偏离「一次一个 mini-feature」，记为 nit。

**Scenario → test:**
- 87 @s1 mousemove 采样/半径节流/坐标除 zoom → `TrueLayerCanvas.test.tsx:112` ✓
- 87 @s1 背景笔刷 label=0 → `TrueLayerCanvas.test.tsx:137` ✓
- 87 @s1 连续采样 + 200 上限 → `TrueLayersPage.test.tsx:140` ✓
- 88 生产强制 owner_strict → `test_owner_strict_prod.py:23` ✓
- 88 dev 保留 opt-in → `:29` ✓
- 88 运行时热改绕过防护 → `:33` ✓
- 88 `_check_bg_asset` fail-closed → `:41` ✓
- 88 回填（edit_history / layer_document / asset_meta）→ `:84` ✓
- 88 回填（**edit_history_archive / layer_snapshot**）→（缺测试）
- 88 幂等不覆盖 / 并发安全 → `:95` / `:105` ✓

### 逐条裁决

**任务 87（连续拖拽笔刷）**
- mousemove 采样 `TrueLayerCanvas.tsx:89-98` → PASS
- 半径节流（`< brushRadius` 跳过）`:96` → PASS
- 200 上限（对齐后端 `MattingIn.strokes max_length=200`）`:50,78,91` → PASS
- 清空重置（`useEffect` 监听 strokes.length/mattingMode 清零）`:62-64` → PASS
- TDD 真 bite：测试按 zoom=2 断言 `[[10,15],[16,17],[20,17]]` 并验证节流/松手停采 → PASS
- 真机拖拽验证：`docs/evidence/brush-drag-check.json`（dragSamples=19、matting 200、errors=0、hasSubject=true）→ PASS
- `TrueLayersPage.tsx` **无需改**：strokes/brushRadius/onStroke/清空按钮/接线均已存在（:21-22, :144, :266-267, :288-289）
- 验证：后端相关回归 42 passed、`git diff --check` 净；前端 `tsc --noEmit` 通过。vitest 全 20 文件（含未改动文件）在本机均于 `describe` 首行报 `Cannot read properties of undefined (reading 'config')` / `Vitest failed to find the runner`——判定为工具链 runner 故障，非本改动引入，本机未能实跑前端用例。

**任务 88（生产 owner 严格 + 历史归属回填）**
- 生产强制 `owner_strict=True`（`config.py:141-143`）→ PASS
- 运行时双保险（`store.py:246-248`）→ PASS
- `_check_bg_asset` 改 `owner_allowed`（`routes_tools.py:97`）→ PASS
- 生产资源路径 fail-closed 全量核对：routes_edit/export/history/assets/library/tools/true_layers 全部走 `owner_allowed`，无残留 `not in (None, user)` 裸放行 → PASS
- `.env.example:55-57` 注释同步 → PASS
- 幂等 / 并发 → PASS
- `init_db` 循环依赖 → PASS（见 Adversarial/Architect）
- backfill 覆盖 5 类权威源 → **BLOCKED**（实现覆盖 5 类，测试只 bite 3 类）
- `init_db` 性能 → **BLOCKED**

### Blockers

- **B1 — 测试缺口：archive / snapshot 回填无断言。** `backend/tests/test_owner_strict_prod.py:66-71` fixture 只造 `EditHistory`/`LayerDocument`/`AssetMeta`，`:84-92` 只断言 `img-legacy / res:res-legacy / img-layer / bg-asset:bg-legacy`；`store.py:275-283` 的 `EditHistoryArchive` 与 `LayerSnapshot` 两条回填分支零测试覆盖。契约点名 5 类权威源，`EditHistoryArchive` 尤其有独立价值（活跃表归档删除后其 image_id/result_id 仅存于归档表）——漏回填会让生产 fail-closed 下用户访问不到自己的归档历史。两条 query 写错 CI 不会发现。补造两类历史行并断言其 key 被回填。
- **B2 — 启动性能：一次性迁移被放进每次 `init_db()`。** `backend/app/core/db.py:64-65` 每次启动调 `backfill_legacy_owners()`；`store.py:269-286` 每次全表扫描 5 张权威表（含无上限的 `edit_history_archive`）构建 candidates，`:291-307` 对每个 key 单独开一个事务 insert（N 个 key = N 个事务）。生产 PG + 大数据量下启动随数据量线性增长、可能分钟级，且与 docstring「一次性迁移」语义矛盾。建议持久化「已回填」标志仅首次/显式迁移执行，或改批量 insert（单事务 execute_values / bulk save）。

### Nits

- `TrueLayerCanvas.test.tsx:43-44` mock 绑 `onTouchStart/Move/End`，但生产 `TrueLayerCanvas.tsx:105-108` 的 Stage 只绑 mouse 事件——测试模拟了生产不支持的触摸路径，属 YAGNI；若不支持触摸拖拽可删。
- `store.py:96` 半径节流用未 round 的 `p.x/zoom` 与 `lastStrokeRef`（round 后整数）比较，单位边界轻微不一致；不影响功能。
- `store.py:302` `except Exception` 吞掉 `database is locked` 等写失败并 `continue`，会静默漏回填（靠下次启动幂等重试兜底）——建议至少区分 IntegrityError 与真实写故障。
- `routes_tools.py:97` `get_asset_image(aid)` 调用两次（既有问题，非本轮引入）。
- 87+88 合并提交偏离「一次一个 mini-feature」（用户本轮授权合并，故不阻断）。

### Adversarial findings

- **Skeptic（assume it's broken）：** 生产 fail-closed 在资源访问路径完整（全量 grep 无裸放行）；`owner_allowed` 四组合（dev/prod × strict 开关）逻辑正确且被 `:33/:41` bite；并发 4 线程回填经 7 passed 验证，PG 下主键冲突走 IntegrityError 幂等成立。边界隐患是 B2 的写失败静默吞没（`store.py:302`）——SQLite 并发下 `database is locked` 被当普通 warning 跳过，该 key 当次不回填，靠重启重试兜底，生产 PG 下不受影响。
- **Architect（does it fit）：** `init_db` 内 `from app.core.store import backfill_legacy_owners` 为函数内局部 import；`store.py:22` 顶部 `from app.core import db as _db`，但 `init_db()` 被 `main.py:23` 调用时 db 模块已完全加载，且 `create_all`（`db.py:61`）先于 backfill（`:65`）执行，`_load_state_from_db`（`store.py:803`，import 时运行）读表时表已存在——**无循环依赖**，依赖方向仍单向（store→db、db 运行时局部依赖 store 函数，属可接受的启动编排）。把回填放在 `db.init_db` 而非 store 自举，边界合理。唯一架构瑕疵是 B2 的「一次性迁移」生命周期放在每次启动路径。
- **Minimalist（what can die）：** `MAX_STROKES=200`、清空重置 `useEffect` 均对应后端 max_length=200 与真实封顶后可再画的诉求，非 YAGNI；touch mock（Nit 1）可删；`.env.example` 两行注释必要。

### DoD 说明

后端 `test_owner_strict_prod.py` 7 passed、受影响回归（`test_state_persistence` / `test_true_layers` / `test_scribble_matting`）42 passed、`git diff --check` 净、前端 `tsc --noEmit` 通过。前端 vitest 本机因工具链 runner 故障（20 文件含未改动者全在首行失败）无法实跑，需实现者在可用环境复跑并确认覆盖 ≥80%。

### Verdict

- [ ] APPROVED
- [x] **CHANGES REQUESTED**

任务 87 实质可 APPROVED（仅 nit）；整体因任务 88 的 **B1（archive/snapshot 回填缺测试）** 与 **B2（init_db 每次全表扫描+逐 key 事务的启动性能）** 阻断，修后复审。
