## Judge: library-and-tools（C1~C6 / @s1..@s8）

**Stats:** 本轮 14 个代码/测试文件（+6 SVG +13 evidence PNG +3 spec 文档）；新增代码约 700 行（未超 3000 行上限，但代码文件数 14 > 12，见 Nit）。分支 `feature/agent-layer-eval`，master 未被直接改动。
**证据来源：** 实现文件逐行阅读 + `git diff` 本轮改动 + 用户实跑结果（pytest 264/1skip、vitest 123、lint/build 0、visual_check 6/6、CDP 9 组全 PASS）+ 已存在的 `progress/library.security.md`。

**Scenario → test：**
- @s1 → `HomePage.test.tsx`「@s1 工具区 6 张 SVG 图标卡」✓（另人工核对 `builtin.py` 6 处注册）
- @s2 → `HomePage.test.tsx`「@s2 左侧导航是内容管理 5 项」✓
- @s3 → `test_library.py::test_s3_*`（3 条）✓
- @s4 → `test_library.py::test_s4_*`（3 条）✓
- @s5 → `test_library.py::test_s5_*`（2 条）△（favorite 复原未断言，见 Nit）
- @s6 → `test_library.py::test_s6_permanent_delete_removes_minio` △（仅 upload 路径，result 路径行为错误，见 Blocker 2）
- @s7 → `HomePage.test.tsx::@s7-reg`（template）+ `App.test.tsx::@s7-reg`（upload / result）✓
- @s8 → `scripts/visual_check.mjs` 真机断言 + 9 张截图 ✓（无 vitest 单测，见 Nit）

---

### 逐条裁决（按用户重点）

**1. C2「使用过的素材自动进我的空间」三处接线 — APPROVED**
- 证据：`HomePage.tsx:138-142` 模板卡 onClick → `createUserAsset({source:"template", ref_asset_id:t.id}).catch(()=>{})`；`EditorPage.tsx:124-126` 上传成功 → `{source:"upload", ref_asset_id:id}`；`EditorPage.tsx:208-210` 工具产出 `onToolResult` → `{source:"result", ref_asset_id:id}`。三处均为真实 API 调用且 `.catch(()=>{})` 静默，不阻断主流程。
- 测试真断言：`HomePage.test.tsx:129-142` 断言 `createUserAsset` 以 `source:"template"` + 正确 ref 被调用，并覆盖登记失败不抛错；`App.test.tsx:161-176` 断言 upload（含 name/ref=img-1）与 result（ref=r1）两类调用。非空断言，上一轮的遗漏已真正补上。

**2. @s1 六个 tool id 均在 builtin.py 注册 — APPROVED**
- 证据：`builtin.py` 注册 `erase`(L351)、`matting`(L367)、`adjust`(L381)、`deliver`(L396)、`outpaint`(L608)、`text_to_image`(L673)，均带真实 handler。`HomePage.tsx:17-24` 六个 id 完全一致，6 张 SVG 存在于 `public/icons/tools/`（matting/deliver/text-to-image/erase/adjust/outpaint）。

**3. 软删 / 恢复原位 / 真删 MinIO / 收藏不复制的断言强度 — BLOCKED（部分）**
- 软删 ✓：`test_s5` 断言资产从列表消失、进入回收站。
- 恢复原位 △：代码 `routes_library.py:203-215` 正确清 `deleted_at` 并重建 favorite，但 `test_s5` 未断言 favorite 复原（只断言 asset 回列表 + 回收站清空）。代码对、测试对该分支不咬合。
- 真删 MinIO △：`test_s6` 用 FakeMinio 断言 `remove_object(bucket,"img-1")` 被真实调用（非空断言，Mock 仅在外部边界，合规）；但只覆盖 upload，result 路径无测试且行为错误 → 见 Blocker 2。
- 收藏不复制 △：`test_s4_favorite_asset_and_no_copy` 只按 `id==aid` 计数为 1；若实现以新 id 复制资产仍会通过，断言偏弱。实现本身不复制，行为正确。

**4. 契约外代码 / 无谓重构 / 测试迁就实现 — APPROVED（无实质违规）**
- 未发现 `console.log`/`print`/`TODO`/`debugger` 残留。三表、9 端点、前端三页/API 封装均直接溯源到 C1~C5，无投机抽象。
- 测试改动均为契约驱动：`HomePage.test.tsx` 把旧「@n1 4 真入口」更新为「@s2 5 项无修图工作台」是 C5 要求，非迁就实现；`visual_check.mjs` 扩大 `realImageCount` 兼容 `/api/cms/assets/` 属既有 CMS 功能，profile 唯一化修复合理。无把断言改成适配错误行为的情况。

**5. @s8 真机三断点证据 — APPROVED**
- 证据：`visual_check.mjs:186-189,224-229,244` 有 `libraryNavItems===5`、`!libraryErrorVisible`、三断点 `libLayoutOk`（<900 宽时 nav 高 ≤100）、`scrollWidth<=innerWidth+2` 的真实 DOM/几何断言；9 张截图 `library-{assets,favorites,recycle}-{1440,768,375}.png` 齐备；用户实跑 9 组全 PASS，375/768 nav 高 53px 已目视核对。

---

### Adversarial findings（diff 较大且触及数据/权限，按原则三评审）

- **Skeptic：** `permanent_delete` 在 `ref_asset_id` 为空时跳过 MinIO 删除直接返回 200，等于「假成功」边界，应明确语义；restore 的 favorite 重建分支无测试覆盖（见 Nit）。
- **Architect：** `routes_library.py` 自建 `get_minio().remove_object(...)` 绕过 `store.py` 的统一删除入口（`store.delete_asset` 含 `owner_allowed` + `_object_name` + `_forget_state`）。正是这条旁路导致 Blocker 1/2：DB 行做了 owner 隔离，物理对象与 key 映射没有。应复用 store 层单一入口。
- **Minimalist：** `recycle_bin.target_type` 支持 `favorite`，但无任何端点会软删 favorite（C4 也只定义 asset 恢复），属未使用场景；`ref_asset_id` 缺校验是真实缺陷不是冗余（见 Blocker 1）。

### Blockers

- **B1（Serious，security-reviewer 已判 BLOCKED）** `backend/app/api/routes_library.py:21-32,72-81,229-237`：`AssetIn.ref_asset_id` 仅 `max_length=64`，无格式/归属校验，`create_asset` 原样落库，`permanent_delete` 直接 `remove_object(bucket, ref)`。任意登录用户可把他人 MinIO 对象名（上传图裸 id / `res:<id>` / 可枚举的 `bg-asset/cms-<hex>`）塞进自己资产的 `ref_asset_id`，软删+永久删除后借服务端权限删掉该对象。已由 `progress/library.security.md` PoC 验证（`purge_status=200`、对象被删）。违反 C1「所有查询强制 owner」的精神与 C6「IDOR/永久删除必须过 security-reviewer」。**待修：** 登记时按 source 还原真实 key 并校验 `store.owner_of(key)==owner`；永久删除前再次按 owner 校验并走 store 统一 key 映射（`:`→`/`），异常 key 直接 400。**security-reviewer 结论为阻断，未修复前 judge 不得放行。**
- **B2（Moderate，直接违反 C4「永久删除真删 MinIO 对象」）** `routes_library.py:229-241` + `EditorPage.tsx:208-210`：工具结果以 `res:<result_id>` 存储（MinIO key `res/<id>`），前端登记只传裸 `id`，`permanent_delete` 删的是不存在的裸 key，却返回 200 并删 DB 行——用户看到「永久删除成功」但生成图仍在对象存储、仍可经 `/api/export/{result_id}` 取回。C2 明确把 result 纳入「我的空间」，故该路径是契约内行为。**待修：** 按 source 拼前缀 + `_object_name` + `_forget_state` 复用 store 删除入口；补 result 场景真删测试（断言 `res/<id>` 被删且 owner 映射清除）。

### Nits

- `test_s5_soft_delete_and_restore:70-83` 未断言 favorite 在 restore 后重建（C4 明确要求「若原位是 favorite 则重建 favorite 行」），建议补 `GET /favorites` 断言。
- `test_s4_favorite_asset_and_no_copy:44-52` 断言按 `id==aid` 计数，若实现以新 id 复制素材仍会通过；改为断言收藏前后 `assets` 总数不变更咬合。
- @s8 无 vitest 单测，仅靠真机断言+截图；C6「每场景 pytest+vitest」字面未满足，建议补一条 `LibraryPage.test.tsx` 三 Tab 渲染测试。
- `permanent_delete:238-241` 未清 favorite 残留行（C4「清 user_asset/favorite 残留行」），正常路径无残留，仅数据不一致时留孤儿收藏；security-reviewer 列为 low/nit。
- 代码文件数 14 > 微 PR 上限 12（新增行 ~700 未超 3000 行）；binary 图标/截图不计入也刚好踩线，建议下轮拆 PR。

### Verdict
- [ ] APPROVED
- [x] **CHANGES REQUESTED / BLOCKED**
- 阻断数：**2**（B1 跨用户 MinIO 删除 PoC 已验证且 security-reviewer 判阻断；B2 result 永久删除未真删、违反 C4）。修复 B1/B2 并通过 security-reviewer 复审后重新提交 judge。

---
---

## 复审：library-and-tools（B1/B2 闭环验证 · 最终裁决）

> 本节为针对上一轮 2 个 blocker 的复审，**取代上方 Verdict**。读码 + 实跑验证，不采信修复声明。分支 `feature/agent-layer-eval`，master 未被直接改动。本轮仅追加本报告，未修改任何实现代码或测试。

**证据来源：** 逐行阅读 `backend/app/core/store.py`、`backend/app/api/routes_library.py`、`backend/tests/test_library.py`、`frontend/src/pages/LibraryPage.test.tsx`、`frontend/src/pages/LibraryPage.tsx`；`git diff --stat` 核对变更范围；亲自实跑后端专项/全量 pytest、前端 lint/build；`progress/library.security.md` 复审（APPROVED，0 critical/0 serious/0 moderate）。

**Stats（本轮增量修复）：** `store.py` +15/-7（`delete_object` 统一入口 + `delete_asset` 复用）；`routes_library.py`、`test_library.py`、`LibraryPage.test.tsx` 为新增文件。本轮增量 4 文件，未新增超 12 文件上限。

### B1 闭环核验（原 Serious：越权删 MinIO）— 闭环 ✅

- **统一入口属实：** `store.py:329-350 delete_object(key,user,asset_id)` 先 `owner_allowed(owner_of(key),user)`（:335），越权/不存在统一 False；清 `_MEM`/`_OWNERS`/`_ASSET_META` 并 `_forget_state`（:339-343）；MinIO 对象名由 `_object_name`（:131-132，`:`→`/`）统一生成（:347）。`delete_asset`（:353-355）已复用它，消除了上一轮 Architect 指出的旁路。
- **登记校验属实：** `routes_library.py:89-96` 对 upload/result 用 `_object_key`（:23-29，upload→裸 ref、result→`res:<ref>`、template→None）还原 key，`_KEY_ID=^[A-Za-z0-9_-]{1,64}$`（:20）拒绝含 `/`/`:` 注入串，越权 403、非法 ID 400；template 只做通用 ID 正则且其 key 返回 None（公开素材不可删）。
- **永久删除校验属实：** `routes_library.py:252-265` 按 source 重新构造 key，删除前二次 `owner_allowed`（:253-254），通过后走 `store.delete_object`（:258），并清 favorite 残留（:262-263）。
- **测试咬合：** `test_s6_foreign_object_cannot_be_registered_or_deleted`（:139-152）以真实 store `put_bytes(owner="bob")` + alice 登记，断言 403、`deleted==[]`、`owner_of(ref)=="bob"`，非空断言。
- **security PoC 复核：** 斜杠注入 400、他人对象 403（对象存活）、绕过 create 直注 payload 纵深防御 403 且对象存活。与 judge 独立读码一致。

### B2 闭环核验（原 Moderate：result 未真删）— 闭环 ✅

- `_object_key("result", ref)` → `res:<ref>`，`store.delete_object` → `_object_name` → `res/<id>`（对象名），并清 owner 映射（owner_of→None，可被 `owner_allowed` 命中）。
- **测试咬合：** `test_s6_result_purge_deletes_res_object`（:122-136）断言 `f"res/{ref}" in deleted` 且 `ref not in deleted`，正是 B2 的核心回归。

### 原 5 条 Nit 处置

| 原 Nit | 处置 | 证据 |
|---|---|---|
| ① restore 未断言 favorite 复原 | 已修 | `test_library.py:87` 补 `GET /favorites` 断言 |
| ② 收藏不复制断言偏弱 | 已修 | `test_library.py:49,56` 补 `len(after)==before` 总数断言 |
| ③ @s8 无 vitest | 已修 | `LibraryPage.test.tsx` 新增 3 条三 Tab 渲染测试；DOM 结构（`data-testid`、`.lib-nav` 5 链、`.active`）已在 `LibraryPage.tsx:52-59,65-124` 核对一致 |
| ④ permanent_delete 未清 favorite 残留 | 已修 | `routes_library.py:262-263` |
| ⑤ 文件数 14>12 | 无新增违规 | 本轮增量 4 文件，属历史累积建议 |

### Scenario → test（复审更新）

- @s1 ✓ / @s2 ✓ / @s3 ✓ / @s4 ✓ 不变。
- @s5 △→**✓**（favorite 复原断言已补，:87）。
- @s6 △→**✓**（upload/result/越权/template 四条真删回归齐备，:105/122/139/154）。
- @s7 ✓ 不变。
- @s8 ✓→**✓（vitest 补齐）**（`LibraryPage.test.tsx` 3 条 + 真机 9 组）。

### DoD 验证（judge 亲自实跑）

- 后端 `pytest tests/test_library.py -q`：**12 passed** ✓
- 后端 `pytest -q`：**267 passed, 1 skipped**（3 条既有 warning）✓
- 前端 `npm run lint`（tsc --noEmit）：**绿** ✓
- 前端 `npm run build`：**绿** ✓（Node 版本与 chunk>500kB 警告，均非错误）
- 用户端到端：静态模板 id `beauty-flatlay` 登记成功并清理；真机 9 组全 PASS。
- **前端 vitest 本机复现受阻（环境，非本轮代码）：** 本机 `npm test`/`npx vitest run --pool=threads` 全部 17 个测试文件均在加载阶段失败（`0 tests` 收集，`Vitest failed to find the runner` / `config undefined`）。根因：本机 Node **20.16.0** < Vite 8 要求的 **20.19+**（build 已明确告警）；失败命中所有文件（含本轮完全未改动的 `client.test.ts`/`home.test.ts`/`App.test.tsx`），与本轮代码无关，且 lint 绿排除 TS 错误。采信用户在合规 Node 环境的 17 files/126 passed 报告，列为观察项而非 blocker。

### Adversarial findings（延续 adversarial 模式）

- **Skeptic：** 伪造 payload 越权删除已由 security 三层 PoC（400/403/403）验证纵深防御；边界健壮性残留：MinIO `remove_object` 异常仅记 warning 仍返回 True（security nit 3，low）。`ref_asset_id` 为空时 `permanent_delete` 只清 DB 不删对象——现 `(owner,target)` 校验链完整，属安全降级而非越权。
- **Architect：** 上一轮核心建议「复用 store 统一删除入口」已落地（:329-355），key 映射单点收敛于 `_object_name`，DB 行与物理对象归属重新对齐。✓
- **Minimalist：** 本轮改动精简，无投机抽象；`_KEY_ID` 正则 + template 不删对象是必要防越权，非冗余。`recycle_bin.target_type=favorite` 未使用仍为历史残留（非本轮引入，non-blocker）。

### security 复审残留 low/nit（non-blocker，记录备查）

1. `owner_strict` 默认 false 且 `_prod_guard` 未强制；正常路径对象均写 owner，当前无可达 PoC。
2. B1「伪造 payload 永久删除 403」仅 security 内联 PoC 验证，未入自动化测试（建议补，防回归）。
3. MinIO 删除失败被吞（健壮性 low）。

### Verdict（最终裁决）
- [x] **APPROVED**
- [ ] CHANGES REQUESTED / BLOCKED
- 阻断数：**0**。B1/B2 均已真闭环（代码 + 测试 + security PoC 三重确认），原 5 条 nit 已处置 4 条、第 5 条本轮无新增违规；后端全量绿、前端 lint/build 绿；前端 vitest 本机受阻于 Node 版本（环境问题，非本轮代码，用户环境已绿）。security-reviewer 复审 APPROVED（0 critical/0 serious/0 moderate）。
