## Security review: HEAD 9a7449c 之后的未提交改动（template-layer-composition）

**Stack:** React 19 + react-konva（Vite/TS 前端） · FastAPI + Pydantic v2 + SQLAlchemy（后端） · JWT HS256 / owner 隔离 + revision 乐观锁
**Found:** 0 critical · 1 serious · 0 moderate · 0 dependency CVE（本轮未改 `package.json` / `requirements.txt`，未执行依赖审计）
**Top risk:** 拖入/点击加层走的 `POST /api/layers/add` 既无层数上限也不扣配额，可无限堆叠图层，而合成导出按 N 层线性耗时却只扣 1 次配额。

**范围：** `git diff HEAD` 显示 7 个已跟踪文件变更，全部在前端（client.ts / TrueLayerCanvas.tsx / TrueLayersPage.tsx / CSS / 两个测试）；后端文件本轮未修改，按审查要求对既有鉴权做确认性核查。

---

### Serious

1. **A04 — 拖放加层无上限、不扣配额，可无限堆叠图层并放大合成成本** — `backend/app/core/true_layers.py:152-161` · `backend/app/api/routes_true_layers.py:55-59,132-139`
   - **Where（证据）：** 100 层上限只存在于 `PageIn.layers = Field(..., max_length=100)`（`routes_true_layers.py:46`），即 `PUT /api/layers/document` 和 `POST /api/templates` 两条路径。`AddLayerIn`（`:55-59`）没有层数概念，`add_layer`（`true_layers.py:152-161`）直接 `page["layers"].append(layer)`，`update_document`（`:130-149`）只校验 `pages` 非空、不校验层数。路由（`:132-139`）没有 `store.consume_quota`，全仓也没有全局限流中间件（`backend/app/main.py:34-35` 只加了 CORS；`security.py:41` 的限流只覆盖注册）。前端 `addTemplateLayer`（`TrueLayersPage.tsx:113-126`）和 `saveTemplate`（`:135-144`）同样无客户端上限。
   - **Why it matters：** 已登录用户可在每次请求间刷新 `revision` 后循环调用 `POST /api/layers/add`，把单个文档的 `pages_json` 撑到任意大小（每次写入还递增 revision/history_seq）。随后 `POST /api/layers/composite`（`routes_true_layers.py:260-329`）会在一次扣 1 单位配额的请求里对每一层做 `Image.open` + `resize` + 混合（`:275-322`），形成"写入近乎免费、合成成本线性放大"的算力/内存滥用面；`GET /api/layers/document` 的响应体也随之无界增长。附带的可观测后果：`true_layers.py:159` 用 `max(z)+1` 覆盖 z，超过 1000 层后 `LayerIn.z` 的 `le=1000`（`routes_true_layers.py:36`）会让后续任何 `PUT /api/layers/document`（改图层属性、加页）稳定 422，等于把用户自己的稿子锁死。本轮 UI 把加层变成一次拖拽/点击一次请求，且 `addTemplateLayer` 不设 `busy`，显著降低了触发门槛。同一根因下 `POST /api/templates` 也无每用户模板数上限、`list_templates`（`true_layers.py:204-206`）无 limit，可无配额写入任意多个最多 50 页 × 100 层的大模板。
   - **Fix（最小）：** 在持有行锁的 `true_layers.update_document` 内对每页 `len(layers)` 做硬上限校验（与 `PageIn.layers` 的 100 对齐，超限抛 `ValueError` → 409）；给 `POST /api/layers/add` 与 `POST /api/templates` 接入既有 `store.consume_quota` 或按用户限流，并给 `list_templates` 查询加 limit。前端在 `addTemplateLayer` 期间置 `busy`、达到上限时禁用图层行。
   - **Risk if changed：** 历史上已超过 100 层的文档将无法再加层（需决定是否存量豁免）；快速连续拖拽会因 `busy` 从并发变串行，`addTemplateLayer` 当前依赖 409 兜底的竞态会消失，属于期望行为。

---

### 已核查，不构成发现

- **A01 越权（结论：既有隔离仍完整）。** 模板写路径 `POST /api/templates`（`routes_true_layers.py:147-149`）取 `Depends(get_current_user)`，`create_template`（`true_layers.py:211-217`）以该 `user` 作为 `owner`；读路径 `list_templates`（`:204-206`）只返回 `SYSTEM_OWNER` 或本人；`apply_template`（`:225-227`）在克隆前显式校验模板 owner。图片侧 `_guard`（`routes_true_layers.py:101-105`）→ `assert_image_owner`（`store.py:815-818`）fail-closed；合成侧逐 key 校验 `owner_allowed`（`routes_true_layers.py:298-310`）；结果/素材读取端点均为 404 统一处理（`routes_history.py:23-31`、`routes_assets.py:61-68`）。拖放载荷只携带 `{templateId, layerIndex}`，页面侧 `templates.find(...)`（`TrueLayersPage.tsx:130`）只从当前用户 `listTemplates()` 返回的数组取值，**无法引用他人模板或注入任意 src**。模板 `src` 未做归属校验属于数据完整性瑕疵，但读取链路处处鉴权，不构成新的越权或泄露。
- **A03 注入 / XSS（结论：无通道）。** `TrueLayerCanvas.tsx:111-126` 先按精确 MIME 过滤，再校验 `kind`、`typeof templateId === "string"`、`Number.isInteger(layerIndex)`；图层字段一律从本地模板状态取，外部 JSON 无法携带 `src`/`content`/`name`。`layerIndex` 为负或超大时数组索引得到 `undefined`，由 `TrueLayersPage.tsx:130-131` `if (!layer) return` 兜底。渲染侧层名走 React 文本节点（`:282`、`:466`），正文走 Konva `Text text={...}`（`TrueLayerCanvas.tsx:207`）而非 HTML，全文件无 `innerHTML`/`dangerouslySetInnerHTML`；缩略图 `<img src>` 只接收 `fetchResultUrl/fetchAssetUrl` 生成的 blob URL（`:49-57`），未把原始 `src` 直接放进 DOM；导航图标的 `maskImage: url(${icon})` 来自硬编码本地常量。
- **输入校验。** `src ≤128` / `content ≤4000` / `name ≤128` / `type`、`blend`、`z` 枚举与范围由 Pydantic 模型（`routes_true_layers.py:22-64`）在 `addLayer` 和 `createTemplate` 两条入口统一拦截；坐标在 `TrueLayersPage.tsx:115-121` 钳制到页面内。
- **既有鉴权。** JWT 仅接受 HS256 且校验 `sub` 与套餐版本（`security.py:113-148`）；生产配置强制替换默认 `SECRET_KEY`、强制 owner 严格模式、禁止 CORS 通配（`config.py:139-151`）。BYOK Key 仍只挂在模型端点（`client.ts:110-127`），新增的 `createTemplate` 不带 `X-Provider-Key`，无密钥泄露。
- **依赖 CVE。** 本轮依赖清单零变更，未新增第三方包，故未执行 `npm audit` / `pip-audit`；无新引入的依赖风险。

### 结论

**CHANGES REQUESTED**（1 serious，必须修复 Serious 项的层数上限与配额后重审）。未发现 A01 越权、A03 注入/XSS 或密钥泄露；鉴权与 owner 隔离在本轮改动后仍完整。

---
---

## 复审（第二轮）：A04 修复复验

**复审范围：** 首轮唯一 serious（A04 无限加层）的修复。未提交改动中后端仅 `backend/app/core/true_layers.py`（新增 `MAX_LAYERS_PER_PAGE=100`、`update_document` 硬校验、`add_layer` z 钳制）与 `backend/tests/test_true_layers.py`（新增 2 条回归）。按指令忽略已确认非发现的 A01/A03 项。
**Found（复审新增）:** 0 critical · 0 serious · 1 moderate（既有、自伤型 z 残留）
**Top risk:** 硬上限落在唯一的文档写入内核，add / PUT / apply / matting 全覆盖且无绕过，A04 已真 bite；残余一条既有的 matting `z>1000 → 后续 PUT 422` 路径未随 add 一并钳制。

### 修复是否真 bite：是

- **唯一写入内核被卡住。** `LayerDocument.pages_json` 的全部业务写入（add / PUT / apply / matting）都汇聚到 `true_layers.update_document`（`true_layers.py:148`）；新增校验（`:136-138`）在写库前对**每个** page 执行 `len(layers) > 100 → ValueError`，路由统一转 409（`routes_true_layers.py:128-129,138-139,161-162,253-257`）。绕过面已封死。
- **并发叠加不可绕过。** 校验虽在行锁外，但它校验的是**即将写入的 pages 参数本身**（非 DB 快照），不受并发影响；revision 乐观锁在 `with_for_update()` 内（`:143,146-147`）保证第二个并发写者必然 409。故「各自读到 99 层→各自 append→并发写 101 层」不成立。
- **入口双保险。** PUT 路径另有 Pydantic `PageIn.layers max_length=100`（`routes_true_layers.py:46`），101 层请求在入口即 422；`DocumentIn.pages max_length=50`（`:51`）限制页数，而 apply / matting / add 均不新增页，文档体积有上界。
- **模板路径不叠加。** `create_template` 受 Pydantic 50 页 × 100 层约束；`apply_template` 是**替换**目标页 layers（克隆后 ≤100，`true_layers.py:240-245`）后再过 update_document 校验，不会把文档撑过 100。
- **测试有效。** `test_t1_add_layer_hard_cap_409`（预置 100 层→add→409）与 `test_t1_update_document_rejects_101_layers`（101 层→ValueError）直接命中核心写入路径，非恒真断言。

### z 钳制：解决了 add 路径，未覆盖 matting（moderate）

- add 路径：`true_layers.py:163` 把新层 z 钳到 ≤1000；且 100 层上限使从 0 递增的 z 最多到 99，首轮点名的「无限加层→z>1000→PUT 422」已被**双重消除**。✓
- 残留：`matting`（`routes_true_layers.py:238,243-250`）仍用 `z=max_z+1 / max_z+2`，**未钳制**。用户先 PUT 一层 `z=1000`（`LayerIn.z le=1000` 合法）再 matting，会写入 z=1001/1002 的层；`update_document` 不校验 z 范围（只校验层数），写入成功，此后该文档任何 PUT 都被 `LayerIn.z le=1000`（`:36`）拒为 422，UI 保存失败，需手动改小 z 才能恢复。
  - **Why：** 数据完整性 / 可用性自伤，非越权、非泄露、非资源放大；matting 本轮未修改、首轮未点名。
  - **Fix（最小）：** 把 matting 两处写成 `min(max_z + 1, 1000)` / `min(max_z + 2, 1000)`；或在 `update_document` 内统一对每层 `z` 做 `min(z, 1000)` 归一化（一处覆盖所有写入路径）。
  - **Risk if changed：** 极低；z 并列时合成按稳定排序，行为不变。

### 是否引入新问题：未发现

- 新增校验只读传入 pages，不写库、不改 revision；失败发生在拿行锁之前，无副作用。
- `p.get("layers", [])` 在内部调用中恒为 list（来自 `get_document` 的 JSON），PUT 路径经 Pydantic 约束，无 `len(None)` 可达路径；属健壮性小瑕疵，非安全问题。
- z 钳制用字面量 `1000` 而非常量，仅风格问题。

### 结论

**APPROVED。** 首轮唯一 serious（A04 无限加层）已真 bite：硬上限落在唯一文档写入内核，覆盖 add / PUT / apply / matting 全部路径，revision 锁与 Pydantic 双重兜底使并发与入口均无法绕过，未引入新问题；z 钳制消除了首轮点名的 add 路径 PUT 422。MODERATE 残留一条：matting 路径的 z 未同步钳制（既有、自伤型），建议按上述最小改法补齐，不阻塞本次合入。按指令未复核 A01/A03；本轮依赖清单零变更，未执行依赖审计。
