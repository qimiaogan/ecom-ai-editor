## Security review: 真图层架构重做（C1~C7，contract.md）

**Stack:** FastAPI 0.115 + Pydantic 2.9 + SQLAlchemy 2.0 + Pillow 10.4 + MinIO；React 19 + react-konva  ·  **Found:** C 0 · S 3 · M 2 · D 0（扫描器不可用，见末节）
**Top risk:** 合成端点把用户可控的图层 `src` 直接交给无归属校验的 `store.get_bytes`，可把他人的结果图/素材烘焙进自己的导出图，构成跨租户图片泄露。

审计范围：本次变更新增/修改的 `routes_true_layers.py`、`core/true_layers.py`、`core/db.py`、`models.py`、前端两个图层组件及测试；认证、store、上传等作为被调依赖一并核对。只读审计，未修改实现或测试。

---

### Critical

无。未发现可直接匿名利用、或无需额外条件即可批量读取他人数据的问题。

---

### Serious

1. **合成导出跨租户读取任意 result / asset（A01 IDOR）** — `backend/app/api/routes_true_layers.py:174` + `backend/app/core/store.py:254-269`
   - **证据**：`data = store.get_bytes(src if src.startswith(("res:", "bg-asset:")) else f"res:{src}")`。`src` 来自 `POST /api/layers/add` / `PUT /api/layers/document` / 模板 apply 写入的图层，完全由用户控制；而 `get_bytes()` 只读 `_MEM`/MinIO，**不调用 `owner_of` / `owner_allowed`**（对比 `/api/results/{id}`、`/api/assets/background/{id}` 均做了 owner 校验）。
   - **攻击**：攻击者用自己账号上传一张图 → 添加一个 `src = "res:<受害者 result_id>"`（或 `bg-asset:<受害者 asset_id>`）的图层 → `POST /api/layers/composite` → 服务端把受害者图片烘焙进新画布并以 `owner=攻击者` 落库 → 攻击者用自己的 JWT 调 `GET /api/results/<新 rid>` 取走图片。且 `src` 为 `res:`/`bg-asset:` 前缀时还接受任意后缀（含 `/`、`..`），没有对象 key 白名单。
   - **风险前提**：result/asset id 是 uuid4().hex，需先通过分享链接、日志或历史记录获得；但拿到任一 id 即可稳定越权读取，且端点本身没有任何授权检查。
   - **Fix**：合成前对 `src` 归一化并校验归属——只允许 `res:<32hex>`、`bg-asset:<32hex>` 或兼容旧文档的裸 id；分别用 `owner_of(key)` + `owner_allowed(..., user)` 校验（裸 id 按 `res:` 与 `bg-asset:` 两种 key 尝试），失败返回 404；再调用 `store.get_bytes`。不要给 `get_bytes` 加静默放行。
   - **Risk**：`_migrate_legacy()` 生成的裸 id 图层需保留兼容分支，否则旧文档合成会失败；系统模板层 `src=None`，不受影响。

2. **旋转文字图层的几何参数无上限，单次请求可打满内存（A04）** — `routes_true_layers.py:26-28`（`LayerIn.x/y/width/height` 为裸 `float`）、`core/true_layers.py:38-41`（仅 `float()` 转换）、`routes_true_layers.py:161-166`
   - **证据**：文字层走旋转分支时 `tw = max(1, int(float(layer.get("width", 200))))`、`th = ...`，随后 `Image.new("RGBA", (tw, th), (0,0,0,0))`；这里**没有** composite 图片层已有的 `1..4096` 上限。页面尺寸虽被 `PageIn` 限制在 64..4096，但图层尺寸不受限。
   - **攻击**：已认证用户 `POST /api/layers/add` 提交 `{"type":"text","content":"x","width":20000,"height":20000,"rotation":1}`，再请求合成 → 单次分配约 1.6 GB；放大参数或并发数个请求即可 OOM worker。100 层/页的上限让一次合成可重复触发。
   - **Fix**：给 `LayerIn.x/y/width/height/rotation/z` 加 `Field(ge=..., le=...)`（建议 width/height ≤4096、x/y 限 ±1e5、rotation ±360、z 0..1000）；并在合成的文字旋转分支对 `tw/th` 再做一次 `≤4096` 的防御性 clamp/拒绝（历史文档可能绕过 Pydantic 校验）。
   - **Risk**：超规格的历史文档合成会由 500/OOM 变成 400，属预期改善；现有合法图层（模板默认 ≤600）不受影响。

3. **`system` 模板命名空间可被普通注册用户占用（A01 授权边界）** — `backend/app/core/security.py:79`、`backend/app/api/routes_auth.py:30`、`core/true_layers.py:197,207,218`
   - **证据**：注册保留名只有 `{"demo"} ∪ admin_set`，用户名正则 `[A-Za-z0-9_-]+` 允许 `system`；`create_template()` 直接把当前用户名写为 `owner`。而 `list_templates()` 用 `owner == "system" | owner == user` 过滤，`apply_template()` 用 `tpl.owner != "system" and tpl.owner != user` 放行。
   - **攻击**：注册开关打开时，注册用户名 `system`，创建任意模板 → 该模板进入**所有用户**的模板列表且所有人可 apply；apply 会覆盖目标页全部图层（`true_layers.py:233`）。此外 `sys_count != 0` 会使内置系统模板永不初始化（`true_layers.py:191`）。这是把「受信系统内容」命名空间暴露给普通用户。
   - **Fix**：在 `register_user()` 的 reserved 集合与 `RegisterIn._username` 中一并拒绝 `system`（含大小写变体）；更稳妥的做法是系统模板用独立哨兵 owner（如 `__system__`）并对该 owner 的写入加 admin 校验。
   - **Risk**：若线上已有名为 `system` 的真实账号，需先决定其模板归属迁移；否则该账号将无法新建模板。

---

### Moderate

4. **图层输入字段校验不完整，错误映射为 409/500** — `routes_true_layers.py:19-43,89-95,101-104,122-124,147-150`
   - **证据**：`LayerIn.id/name/content` 无 `max_length`；`type`/`blend` 是裸 `str`；`background` 仅校验 `startswith("#")` 且长度 ≤32；非法 type/blend 由 `new_layer()` 抛 `ValueError`，在 `put_document`/`add_layer` 被统一映射成 **409 Conflict**，在 `create_template` 未捕获直接 500；`Image.new(..., bg)` 遇到 `#zzzzzz` 会抛异常。
   - **影响**：单个请求可写入 50 页 ×100 层 × 任意长度字符串的 `pages_json`，造成 DB/内存膨胀；错误语义错乱也不利于客户端区分「并发冲突」与「输入非法」。
   - **Fix**：给 `id/name/content` 加合理上限（如 64/128/4000）；`type`/`blend` 改 `Literal[...]`；`background` 用 `^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$`；把校验类 `ValueError` 映射为 400/422，仅 revision 冲突保留 409。
   - **Risk**：历史超长文字内容会被拒；上限需按真实文案长度设定。

5. **合成/图层写端点不受配额与限流保护** — `routes_true_layers.py:107-124,127-139`；对比 `routes_tools.py:61-64,109-112`
   - **证据**：工具/编辑端点统一走 `consume_quota()` 与 daily limit；新端点的 `add_layer`、`put_document`、`apply_template`、`composite` 均无配额检查，应用也无全局 rate-limit 中间件（全仓检索无 slowapi/中间件命中）。
   - **影响**：已认证账号可高频调用合成，每次最多 4096² 画布 + 100 层 LANCZOS 缩放/旋转，消耗 CPU/内存且落库新结果对象；也可无限创建模板（`create_template` 无数量上限）膨胀 DB。
   - **Fix**：在 `composite`（及模板创建/apply）复用 `_charge()`/`consume_quota(user, 1)`，并对这组端点加按用户的请求频率限制。
   - **Risk**：免费用户合成次数将受限，属产品决策；配额不足时需明确 429/403 文案。

---

### 已核对：未发现问题 / 观察项

- **IDOR 主链路**：`_guard()`（`routes_true_layers.py:76-80`）覆盖 `GET/PUT document`、`add`、`apply`、`composite` 全部端点，`assert_image_owner()` fail-closed（`store.py:719-722`）；模板 owner 隔离在 `true_layers.py:218` 为真（除 Serious 3 的命名空间问题）；不存在的图片统一 404。合成内的**素材**读取是唯一缺口（Serious 1）。
- **SQL 注入**：`db.py:65-74` 的 f-string DDL 仅由 `init_db()` 以常量调用（`_ensure_column("layer_document", "pages_json", "TEXT")`），table/column/ddl 均非外部输入；新代码其余持久化为 SQLAlchemy ORM 参数化查询。安全。
- **XSS**：两个前端文件无 `dangerouslySetInnerHTML`/`innerHTML`/`eval`；`layer.content`、`a.filename`、`l.name` 均作为 React 文本子节点渲染，Konva `<Text>` 绘制到 canvas；`fetchResultUrl`/`fetchAssetUrl` 对 id 做 `encodeURIComponent` 后生成 blob URL。未发现 XSS sink。
- **Secrets**：`git ls-files` 仅命中 `backend/.env.example`；模型 Key（`flux_api_key`/`dashscope_api_key`）来自 env、默认空串，未入日志；未发现 `sk-`/`AKIA` 命中。注意 `config.py:18,31-32` 的 `change-me-in-prod` 与 MinIO 默认口令是既有开发默认值（非本次变更），生产部署必须覆盖。
- **revision 乐观锁**：`update_document()` 使用 `with_for_update()` + `expected_revision` 比对并返回 409；`add_layer`/`apply_template` 先读后写并传读到的 revision，并发第二次请求会 409 而非静默覆盖。有效。
- **GET 写副作用**：`get_document()` 首次访问建行与旧 `layers_json` 迁移均限定 `user + image_id`，由 `_guard` 前置授权，可接受；`list_templates()` 在 `sys_count==0` 时于 GET 内写入系统模板，属全局写但影响有限（与 Serious 3 相关）。
- **历史快照 200 上限**：真图层 `update_document()` 只递增 `history_seq`，**不写 `LayerSnapshot`**，因此该上限对新链路不适用；页面面板的撤销/重做按钮目前仅弹提示（`TrueLayersPage.tsx:250-251`）。属功能缺口，非安全问题。
- **前端 accept 与后端 MIME**：两处 `accept="image/*"` 比后端 `_ALLOWED={png,jpeg,webp}` 更宽（SVG/GIF 会被后端 400），后端更严，不构成绕过。
- **观察（非安全）**：`addAssetLayer()` 写入的 `src` 是裸 `asset_id`（`TrueLayersPage.tsx:62`），但合成对裸 id 统一加 `res:` 前缀（`routes_true_layers.py:174`），素材层在导出时被静默跳过。修复 Serious 1 时应一并归一化 `bg-asset:` 前缀。

### 依赖 CVE

- `pip-audit` 未安装，未扫描后端依赖。
- `npm audit --omit=dev --audit-level=high` 失败：当前 registry（npmmirror）未实现 `/-/npm/v1/security/*` 审计端点。两处均为**未能扫描**，不代表 0 漏洞；建议在可访问 npm registry / 安装 pip-audit 的环境补跑。

---
---

## 复检（针对 judge 第二轮 Blocker 5 / Blocker 6 的独立验证）

**复检基线**：工作区当前代码（`routes_true_layers.py` / `core/true_layers.py` / `core/store.py` / `core/config.py` / `core/security.py` / `routes_auth.py` / `tests/test_true_layers.py`）。只读审计，未修改任何实现或测试文件。

**独立验证手段**（不采信声明）：
1. 通读上述文件实际代码（非 diff、非注释）。
2. `python -m pytest tests/test_true_layers.py -q` → **13 passed**。
3. 临时脚本（运行后已删除）以 `alice`(攻击者)/`bob`(受害者) 双身份真实打 API，读取**导出 PNG 像素**复刻攻击，而非只看状态码。

**复检后计数：C 0 · S 0 · M 1（残留，non-blocking）+ 1 low 观察 · D 0（扫描器仍不可用）**
**状态：APPROVED（附 1 项条件性残留）** —— 首轮唯一的跨租户泄露（S1 核心）与 judge 第二轮点名的两个 security blocker（A01 读取顺序错配、M5 配额）在代码层均已闭环并有独立证据。残留项属项目既有约定/配置风险，非本轮新引入，不构成可利用的跨租户泄露，给出风险接受条件。

### 逐条闭环证据（独立复现数据）

1. **S1/A01 跨租户读取 —— 已真修复。** 现实现 `routes_true_layers.py:202-214` 从"任一候选放行即读取"改为"逐候选 `get_bytes(k) is not None and owner_allowed(owner_of(k), user)` 过滤，`data = get_bytes(allowed[0])` 只从**通过鉴权的那一个** key 读取"；裸 id 才生成 `res:`/`bg-asset:` 双候选，带前缀只生成本身一个候选，非 32hex 裸 id 与非前缀直接 404。独立复刻 judge 的精确攻击（受害者红色 `res:<32hex>`、攻击者蓝色 `bg-asset:<同 id>`、攻击者 JWT + `src=<裸 id>`）：
   - 场景 A（受害者占 `res:`、攻击者占 `bg-asset:`）：**200，像素 `(0,0,255)` 蓝（攻击者自己的）**，非受害者红色；
   - 场景 B（反向，受害者占 `bg-asset:`）：**200，蓝**；
   - 场景 C/G（显式 `res:<他人 32hex>` / `garbage`）：**404**；
   - 场景 H（显式 `bg-asset:<他人 32hex>`）：**404**。
   结论：`allowed[0]` 与鉴权对象一致，judge 第二轮实测的 red 泄露路径无法复现。`test_t3_composite_rejects_foreign_layer_src`（`tests/test_true_layers.py:191-212`）覆盖裸 id 双候选与显式他人前缀两条路径；提醒：该用例注释称"攻击者占 bg-asset:"但代码实际只 put 了受害者的 `res:`、未 put 攻击者的 `bg-asset:`，不过在默认 `owner_strict=False` 下缺失的 `bg-asset:` 候选 owner=None→宽松放行仍会让旧错误实现读到受害者图并断言失败，故测试仍具 bite（本轮已用真正双对象场景 A 额外确认修复有效）。
2. **S2 旋转文字几何 —— 已闭环。** `LayerIn.width/height` 加 `Field(1..4096)`、`x/y ±1e5`、`rotation ±360`、`z 0..1000`、`opacity 0..1`（`routes_true_layers.py:26-35`）；合成文字分支对 `tw/th` 再做 `min(4096, …)` clamp（`:189-190`）。独立提交 `width=20000,height=20000,rotation=30` → **422**。历史脏文档直写也受 clamp 兜底。
3. **S3 system 命名空间 —— 已闭环。** `true_layers.py:15` 引入 `SYSTEM_OWNER="__system__"`，`list_templates`/`apply_template`/内置模板均按该哨兵隔离（`:171,196,205,226`）；`security.py:79` 保留集合加入 `system`/`__system__`，`register_user` 以 `casefold()` 比对。独立注册 `system`/`__system__`/`SYSTEM`/`Demo` → **全部 rejected**。
4. **M4 输入强类型 —— 已闭环。** `LayerIn`/`PageIn` 改 `Literal[type/blend]` + `Field(max_length/pattern/ge/le)`（`routes_true_layers.py:20-50`），`background` 用严格 hex 正则；`test_t2_malicious_page_rejected` 的 `width=10**9` → 422。合成处对 `bg` 独立复用同一正则（`:176`，历史脏数据亦 400）。
5. **M5 配额 —— 已闭环。** `composite`（`:168-169`）与 `apply_template`（`:131-132`）均先 `store.consume_quota(user, 1)`，不足返回 **429**。独立把 `quota_daily=0` 后请求合成 → **429**。`consume_quota` 为 DB 行锁原子扣减、生产 fail-closed（`store.py:452-472`）。
6. **背景色 / blend（本轮新增改动）—— 已核对。** 背景色在 `PageIn`（`:43`）与 composite（`:176`）双处严格 hex；`_paste_blended`（`:141-161`）对 multiply/screen/overlay 用 `Image.composite(effect, region, tile.getchannel("A"))` 以 tile alpha 为 mask，透明区不再污染；文字层也走同一合成路径并 putalpha 缩放，`test_t3_composite_pixel_semantics`（`:172-188`）断言 opacity 生效且存在纯白（未污染）像素，13 passed 含该用例。

### 未闭环项 / 残留（不阻断 APPROVED）

- **M6（residual, Moderate, 既有全局约定，非本轮引入）`owner_strict=False` 下无归属对象仍被宽松放行** — `store.py:241-245` + `config.py:63` + `routes_true_layers.py:210-211`
  - **证据**：`owner_allowed(None, user)` 在 `owner_strict=False` 时返回 `True`。独立复现：放一个 `owner=None` 的 `res:<32hex>` 红图，攻击者 `src` 指向它 → **200，像素 `(255,0,0)` 红（读到无归属对象）**；flip `owner_strict=True` 后 `owner_allowed(None, alice)=False`，路径失败。
  - **为何不阻断**：正常写入路径（`routes_upload.py:38`、`routes_tools.py:153,159,219,222,233`、`routes_edit.py:104,146`、`routes_assets.py:45`、`routes_true_layers.py:232`）全部带 `owner=user`；无归属 key 仅来自历史遗留或 DB 写穿失败。项目已明确"dev 宽松/prod 严格"约定并有 `test_security_followup.py:51` 严格模式测试。攻击者无法把他人**有归属**对象变为无归属，S1 实测泄露路径（有归属受害者图）已封死。
  - **残留风险**：`config.py:63` 默认 `False`，且 `_prod_guard`（`:139-149`）**未强制**生产环境 `owner_strict=True`，`.env.example:56` 亦为 `false`。若生产漏配，则"prod 严格"仅是口头约定。
  - **Fix（最小）**：在 `_prod_guard` 增加 `if app_env != "dev" and not owner_strict: raise ValueError(...)`；部署模板将 `OWNER_STRICT=true` 设为生产默认；上线前回填历史 `ResourceOwner`。本轮不改此全局语义以免破坏 dev/离线链路。
  - **Risk**：生产若存在未回填归属的历史对象，严格化后这些对象在合成/删除/读取处会被拒，需先回填。
  - **接受条件**：确认生产 `OWNER_STRICT=true` 已强制且历史归属已回填前，此项保持开放。

- **Low 观察：带前缀的 `src` 未做 32hex 后缀白名单 / key 注入面** — `routes_true_layers.py:204-205`
  - **证据**：`if src.startswith(("res:", "bg-asset:")): candidates = [src]` 只判前缀，不校验后缀为 32hex。独立复现：`src="res:nothex"` 且 owner=本人 → **200**（声明"非 32hex 直接 404"仅适用于裸 id，对带前缀不成立）；`src="res:../../victim"` 在 `owner_strict=False` + 内存命中时 → **200**（MinIO 会拒绝含 `..` 的对象名，仅 `_MEM` 命中可读）。
  - **影响**：仅能读取本人对象，或在 M6 宽松默认下读无归属对象；不构成对他人**有归属**对象的越权。当前为纵深防御/纵深缺口，非可利用跨租户泄露。
  - **Fix（可选，最小）**：`re.fullmatch(r"(res:|bg-asset:)[0-9a-f]{32}", src)` 才纳入候选，否则 404；从根上消除 key 注入面，并使"非 32hex → 404"声明全称成立。
  - **Risk**：若历史/系统文档存在带冒号的非标准内部 key 依赖合成，收紧后会被 404，需确认无此类数据。

### 复检结论

judge 第二轮要求关闭的两项 security blocker —— **S1/A01 跨租户读取顺序错配** 与 **M5 配额缺失/门禁报告** —— 已分别以"逐候选鉴权后读取"和"consume_quota→429"在代码层真实闭环，并有双身份像素级复现证据；首轮 S2/S3/M4 及本轮背景色/blend 改动一并核对通过。**判定 APPROVED（附条件）**：唯一残留为 `owner_strict` 生产未强制（M6，既有全局约定），需在部署侧强制 `OWNER_STRICT=true` 并回填历史归属后方视为完全闭环；在此之前该项保持开放但不构成本轮真图层改动的安全阻断。
