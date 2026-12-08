## Security review: library-and-tools（本轮改动）

**Stack:** FastAPI 0.115 + SQLAlchemy 2.0 + pydantic 2.9 + python-jose(HS256) + MinIO 7.2 / React 19 + Vite · **Found:** 0 critical · 1 serious · 1 moderate · 2 low/nit · D 0（依赖清单本轮未改动；pip-audit 未安装，未跑 CVE 扫描）
**Top risk:** 任意已登录用户可把他人的 MinIO 对象名塞进自己的 `ref_asset_id`，在回收站「永久删除」时借服务端权限删掉该对象——数据库行做了 owner 隔离，物理对象没有。

### Critical

无。

### Serious

1. **永久删除可按用户可控的 `ref_asset_id` 删除任意 MinIO 对象（跨用户/全局数据破坏，A01/A04）** — `backend/app/api/routes_library.py:21-32,72-81,229-237`
   - **证据：** `AssetIn` 对 `ref_asset_id` 只有 `max_length=64`，没有格式/归属校验；`create_asset` 原样落库；`permanent_delete` 从 `original_payload` 取出 `ref` 后直接 `get_minio().remove_object(bucket, ref)`，全程未调用 `store.owner_of()` / `owner_allowed()`，也没有 `store._object_name()` 的前缀归一化。
   - **攻击：** 攻击者用自己的账号 `POST /api/library/assets` 把 `ref_asset_id` 设为他人对象名（上传图是 32 位 hex 的 `image_id`；结果图是 `res/<result_id>`；CMS 素材是 `bg-asset/cms-<hex>`，而 `cms-*` id 可从公开的 `/api/materials`、`/api/cms/assets/{id}` 直接枚举），再软删 + 永久删除，服务端就会替他删掉该对象。共用同一 MinIO 桶、无 owner 校验 → 可删除他人上传图和已发布营销素材，造成不可逆数据丢失。默认演示账号 `demo/demo1234` 始终可登录，进一步降低门槛（既有问题，非本轮引入）。
   - **PoC（只读验证，Mock MinIO + 临时 SQLite）：** 以 alice 身份创建 `ref_asset_id="bg-asset/cms-deadbeef...000"` 的资产 → 软删 → 永久删除：`purge_status=200`，`remove_object_calls=[('ecom-ai-editor', 'bg-asset/cms-deadbeef000000000000000000000000')]`。
   - **修复：** 创建/登记时按 `source` 还原真实 key 并校验所有权（上传→裸 id、result→`res:<id>`、template→对应素材 key），拒绝 `store.owner_of(key) != owner` 的登记；永久删除时也要在 `remove_object` 之前再次按 owner 校验，并走 `store` 的统一 key 映射（`:`→`/`），对不符合预期格式的 key 直接 400。不要信任 `original_payload` 里的 ref 作为可删对象名。
   - **风险：** `owner_strict=false` 的历史资产可能没有 owner 记录，严格化后会删不掉；上线前回填 `ResourceOwner` 或按 dev/prod 分档放宽。

### Moderate

2. **result 类资产「永久删除」实际没删到对象，客户图片长期残留** — `routes_library.py:229-241`、`frontend/src/pages/EditorPage.tsx:208-210`、`backend/app/api/routes_tools.py:152-153`、`backend/app/core/store.py:131-132`
   - **证据：** 工具结果以 `put_image(f"res:{result_id}")` 存储，MinIO 对象名经 `_object_name()` 变为 `res/<result_id>`；前端登记时只传裸 `result_id`；`permanent_delete` 因此调用 `remove_object(bucket, result_id)`，删的是不存在的 `<result_id>` 对象，但仍返回 200 并删除 DB 行。同时没有清 `_OWNERS`/`ResourceOwner`/`_MEM`，owner 映射仍在。
   - **为什么重要：** 用户看到「永久删除成功」，但 AI 生成图仍在对象存储中，仍可通过 `/api/export/{result_id}`（owner 未清）取回，属于数据删除承诺落空 / 隐私留存问题；也是 finding 1 能成立的同源缺陷（key 映射不一致）。
   - **修复：** 复用统一的 store 删除入口（按 `source` 拼前缀 + `_object_name` + `_forget_state`），删除对象成功后再回报；补一条 result 场景的永久删除测试（断言真实 key `res/<id>` 被删）。
   - **风险：** 需兼容历史无前缀脏数据；可先按 `source` 猜测再回退裸 key。

### Low / nit（契约未要求审计，不作为 blocker）

3. **高危操作无审计轨迹** — `routes_library.py:219-242`（永久删除 / MinIO 删除）、`:193-216`（恢复）。项目已有 `AdminAudit`、`BillingAudit`，library 侧无任何记录。建议复用审计表记 `actor/action/target_type/target_id/ts`，便于事后追责数据破坏。
4. **`permanent_delete` 未清理 favorite 残留行** — `routes_library.py:238-241` 与契约 C4「清 user_asset/favorite 残留行」不符。软删流程已删收藏，正常路径无残留；仅在数据不一致时留下孤儿收藏。补一条按 `(owner, target_type='asset', target_id)` 的 delete 即可。

### 契约重点核对（8 项）

1. **IDOR：** DB 层全部通过——9 个端点的查询/写入均带 `owner == get_current_user()` 过滤，`_owned_asset` 双条件（id+owner），跨用户统一 404（测试 s3/s4/s5 覆盖）。**例外是物理对象**：finding 1 中 DB 行隔离但 MinIO 对象未隔离。
2. **认证：** 通过——9 个端点全部 `Depends(get_current_user)`（`app/core/security.py:147` → `_valid_payload`：HS256 固定算法、exp、pv 版本校验），无匿名可读路由；router 在 `main.py:48,50` 统一挂载，无旁路。
3. **收藏夹：** 通过——`target_type` 白名单（`:18,39-44,165`）；material 必须 `published`、asset 必须本人且未删（`:122-130,144-150`）；只写 `favorite` 表不复制素材（测试 s4 断言）。
4. **软删/恢复：** 通过——`original_payload` 由服务端在软删时生成，当前 API 无用户写入路径；restore 按 `recycle.id + owner` 定位、按 `asset.id + owner` 复原、重建 favorite 也带 owner，恢复后删 recycle 行；不存在伪造/越权写入。
5. **永久删除：** 部分不通过——`get_minio().remove_object` 确有调用（测试 s6 用 Mock 验证），且 recycle/asset 行按 owner 删除；但对象名不受 owner 约束（finding 1），且 result 对象实际未删（finding 2）。
6. **输入校验：** 通过——`source`/`target_type` 白名单 + pydantic validator，`id` 有长度上界，ORM 参数化查询无 SQL 注入；错误文案为固定短句，未回显内部路径/堆栈（`permanent_delete` 用 `from None` 抑制上下文）。
7. **前端：** 通过——`LibraryPage.tsx:115` 永久删除有 `window.confirm` 二次确认；6 个 SVG 仅有 `xmlns` + `path/circle/rect`，无 `<script>`、事件处理器、外链、`javascript:`、`foreignObject`。
8. **审计：** 缺失，按 low/nit 报告（见上）。

### 其它

- **密钥：** 通过——未发现跟踪的 `.env` 或硬编码 `sk-`/`AKIA`/模型 Key；`flux_api_key`/`dashscope_api_key` 仅从环境变量读取且默认空；`.env.example` 只有占位默认值，生产有 `_prod_guard` 拒绝 `change-me-in-prod` / `minioadmin` / CORS `*`。
- **依赖：** 本轮 `requirements.txt`、`package.json` 未改动；pip-audit 未安装，未做 CVE 扫描（无新增依赖风险面）。

### 结论

**APPROVED：否（阻断）**。DB 层 IDOR 防护、认证与输入校验质量良好，但 Serious 项是真实可用的跨用户数据破坏原语，且已用 PoC 验证；需修复 finding 1 并复审后方可批准。Moderate 项建议同批修复（同一代码路径），low/nit 项不阻断。

---

## 复审：library-and-tools（针对上一轮 1 serious + 1 moderate）

**复审范围：** 实际代码 `backend/app/core/store.py`、`backend/app/api/routes_library.py`、`backend/tests/test_library.py`，并交叉核对 `backend/app/core/config.py:62-63`、`backend/app/api/routes_upload.py:37-38`、`backend/app/api/routes_tools.py:152-153` 以确认 key 命名与 owner 记录来源；不采信修复声明，逐条读码 + 实跑验证。
**验证手段：** 后端全量 pytest、library 专项 pytest、三个内联 PoC（含绕过 `create_asset` 直接注入他人 ref 回收站记录的纵深防御场景）。
**复审结论：** 0 critical · 0 serious 未修复 · 0 moderate 未修复 · 3 low/nit 残留。**APPROVED：是**（上一轮阻断项已真修复）。

### Finding 1（原 Serious：按 `ref_asset_id` 越权删除任意 MinIO 对象）— 已修复 ✅

逐条核对本轮声明：

1. **`store.delete_object` 统一入口（`store.py:329-355`）属实。** 函数先 `owner_allowed(owner_of(key), user)`（:335），越权或不存在统一返回 False；随后清 `_MEM`/`_OWNERS`/`_ASSET_META` 并调 `_forget_state`（:339-343）；MinIO 对象名由 `_object_name`（:131-132，`:`→`/`）统一生成（:347），调用方不再能直接传对象名。`delete_asset` 已改为复用它（:353-355）。
2. **`create_asset` 归属校验（`routes_library.py:89-96`）属实。** `_object_key`（:23-29）按 source 还原内部 key，`_KEY_ID = ^[A-Za-z0-9_-]{1,64}$`（:20）拒绝含 `/`、`:` 的注入串；upload/result 走 `store.owner_allowed(store.owner_of(key), owner)`，越权 403、非法 ID 400；template 仅做通用 ID 正则校验且其 `_object_key` 返回 None，公开素材不可删。
3. **`permanent_delete` 不再直删裸 ref（`routes_library.py:252-265`）属实。** 按 source 重新构造 key（result→`res:<ref>`），删除前再次 `owner_allowed` 校验（:253-254），通过后调 `store.delete_object`（:258）；favorite 残留行同步清理（:262-263）。

**PoC 复现（只读，Mock MinIO + 临时 SQLite）：**
- 原报告 PoC（alice 把 `bg-asset/cms-<32hex>` 作为 upload 的 `ref_asset_id` 登记）→ **400**（`_KEY_ID` 拒绝斜杠），根本进不了回收站。
- 他人裸 image_id（owner=bob）作为 alice 的 upload ref → **403**，`owner_of` 仍为 bob，对象未动。
- 绕过 `create_asset`，直接以 alice 身份注入 `original_payload.asset.ref_asset_id = bob 对象名` 的回收站记录并永久删除 → **403**，对象存活，`remove_object` 未被调用（纵深防御生效）。

**判定：** 跨用户/全局数据破坏原语已消除；上一轮"DB 行隔离但物理对象未隔离"的缺口闭合。

### Finding 2（原 Moderate：result 永久删除未删到对象）— 已修复 ✅

- `permanent_delete` 用 `_object_key("result", ref)` 得到 `res:<ref>`（`routes_library.py:27-28,252`），交给 `store.delete_object` → `_object_name` 映射为 `res/<id>`（`store.py:131-132,347`），并清 `_OWNERS`/`ResourceOwner`/`_MEM`（:339-343）。前端只传裸 result_id 的约定在服务端被正确还原。
- 新增回归 `test_s6_result_purge_deletes_res_object`（`test_library.py:122-136`）断言 `res/<id>` 在删除列表、裸 id 不在，实跑通过。
- result 对象确由 `put_image(f"res:{result_id}", ..., owner=user)` 写入（`routes_tools.py:152-153` 等），owner 记录存在，归属校验可命中。

**判定：** "永久删除成功但对象残留、可经 export 取回"的问题已修复；复用统一入口也避免了后续 key 映射再次漂移。

### 附带修复（上一轮 low/nit）

- **#4 favorite 残留行：** 已修复。`permanent_delete` 增加按 `(owner, target_type='asset', target_id)` 的 delete（`routes_library.py:262-263`），符合契约 C4。
- **#3 审计轨迹：** 本轮未处理，仍为 low/nit（non-blocker，非本轮修复范围）。

### 残留 low / nit

1. **`owner_strict` 默认 false 且生产未强制（`config.py:62-63`，`_prod_guard` 未校验）。** 注释称"prod 默认开启"，但字段默认 `False`；若生产漏配 `OWNER_STRICT=true`，对**无 owner 记录**的对象（历史/DB 写穿失败）仍会宽松放行登记与删除。正常流程中 upload/result/bg-asset 均写 owner（`routes_upload.py:38`、`routes_tools.py:153`、`store.py:221`），CMS 公共素材的内部 key 含冒号会被 `_KEY_ID` 拒绝，故当前无实际可达 PoC；建议生产强制开启或在 `_prod_guard` 校验。
2. **B1 回归测试覆盖缺口（`test_library.py:139-152`）。** 用例只验证"他人对象不可登记（403）"，未直接断言"伪造 payload 的永久删除 403 且不删对象"。本复审已用内联 PoC 手工验证纵深防御有效，建议把该场景补进自动化测试以防回归。
3. **MinIO 删除失败被吞（`store.py:347-350`）。** `remove_object` 异常仅记 warning，函数仍返回 True 并清空 owner/内存状态；极端情况下 MinIO 对象残留而 owner 已清，dev 宽松模式下可能经 export 取回。建议失败时保留 owner 记录或向上返回失败状态（低优先级健壮性）。

### 验证记录

- `python -m pytest -q`：**267 passed, 1 skipped**（与声明一致，3 条既有 warning）。
- `python -m pytest tests/test_library.py -q`：**12 passed**（含 4 条新增回归）。
- 内联 PoC：A=400、B=403（owner 仍 bob）、C=403 且对象存活 / MinIO 未删；result 与 template 场景由专项测试覆盖并通过。
- 本次复审未修改任何实现代码或测试；仅追加本报告，原文完整保留。
