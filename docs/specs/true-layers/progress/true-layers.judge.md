## Judge: 真图层架构重做（模式 A，任务 77–82）(@t1..@t7)

**评审基线**：工作区未提交改动（`git status` 为 M/??），非 `master...HEAD`（后者是历史 332 文件分支）。本轮改动 16 个代码/文档文件 + 1 张真机截图；新增约 1107 行、修改约 84 行，合计 ~1190 行。
**证据复核**：后端 `pytest tests/test_true_layers.py` 实跑 **7 passed** ✓；前端测试/lint/build 为用户口述，未独立复核；真机仅见 `user-image-upload.png` 上传截图 + 口述，无 DOM/API 层数报告落盘。

**Scenario → test:**
- @t1 → `test_t1_document_has_pages_and_rich_layers` ✓；`test_t1_add_layer_is_independent_element` ✓；`test_t1_revision_conflict` ✓；`test_t1_owner_isolated` ✓；**旧四字段迁移子场景 → (MISSING)**
- @t2 → `test_t2_template_apply_deep_copies_layers` ✓；`test_t2_template_owner_isolated` ✓；**系统模板合规性（≥3 层含 image+text）→ (MISSING)**
- @t3 → `test_t3_composite_merges_visible_layers` ✓（弱断言，仅 200 + 字节存在）；**blend/文字 rotation/format → (MISSING)**
- @t4 → `TrueLayersPage.test.tsx`：**(MISSING 真实覆盖)** —— `vi.mock("../components/TrueLayerCanvas")` 把整个画布换成 `<div>`，渲染数量/选中/拖动/变换全部零真实测试
- @t5 → `TrueLayersPage.test.tsx` @t5 素材单层 ✓ / @t2 模板层组 ✓（API 层全 mock）
- @t6 → `TrueLayersPage.test.tsx` @t6 历史折叠/中文/四入口 ✓（面板功能不全，见 B8）
- @t7 → pytest ✓；真机 DOM/API 证据（口述 + 1 截图，无报告）；**security-reviewer → (MISSING)**

### Blockers
- `backend/app/core/true_layers.py:179-182` **@t2 系统模板 2 违反 C2**。契约要求"系统模板至少 2 个，每个 ≥3 个不同类型层（含 image + text）"，但「白底商品图」只有 2 层（base image + 商品位 image），无 text 层。模板 1 也仅 image+text（2 类），未达"≥3 个不同类型"的严格语义。
- `backend/app/api/routes_true_layers.py:127-153` **@t3 合成未实现 blend，违反 C3**。C3 明确"opacity/blend/rotation 生效"：图片层用 `canvas.paste(..., im)` 恒为 source-over，multiply/screen/overlay 完全未处理；文字层只用了 opacity，**rotation 未应用**。`CompositeIn:61-63` 也缺契约要求的 `format` 字段（恒 PNG）。这是用户在重点核对项 3 点名的"简化处"，属契约违背而非可选项。
- `frontend/src/components/TrueLayerCanvas.tsx:2,48-57` **@t4 Transformer 缩放旋转未实现，违反 C4**。import 无 `Transformer`，未渲染 `<Transformer>` 也未把 selected node attach 上去；`onTransformEnd` 是永不会触发的死代码。缩放/旋转仅能通过属性面板数字框，非契约要求的画布 Transformer 交互。
- `frontend/src/components/TrueLayerCanvas.tsx` / `frontend/src/pages/TrueLayersPage.tsx:200-202` **@t4 对比滑杆未保留、点选模式未接线，违反 C4**。画布无对比滑杆；`pointMode/onPointAdd` 虽在组件实现，但页面调用未传，等于死代码。
- `frontend/src/pages/TrueLayersPage.test.tsx:14-18` **@t4 零真实测试覆盖**（tests bite 违反）。画布组件被整体 mock，`data-layer-count` 只是读 props，若 Konva 渲染/选中/拖动逻辑整体坏掉测试仍绿。契约 C7 要求"图层渲染数量、选中/变换"的 vitest，当前完全缺失。
- `backend/tests/test_true_layers.py`（全文）**@t1 旧数据迁移零测试**。C7 要求 pytest 覆盖"迁移"，`_migrate_legacy`/`layers_json → pages_json` 无任何用例；features @t1 明确含"旧四字段数据迁移"。
- `backend/app/api/routes_true_layers.py:37-52,79-85,103-105` **输入校验缺口（安全）**。`DocumentIn.pages`、`TemplateIn.pages` 均为裸 `list[dict]`，绕过 `LayerIn`/`new_layer` 校验。可写入 `x="abc"`（composite 中 `float()` 抛 500）、`width=1e9`（`Image.new` 巨量内存 DoS）、任意 `type/blend`（前端 `as never` 强转）。违反 C1"全部必填或显式默认"及"不返回半成品/明确错误"。
- `frontend/src/pages/TrueLayersPage.tsx:208-253` **@t6 面板功能不全，违反 C6**。图层面板无透明度（opacity）控件、无层级顺序调整（上移/下移）；页面面板仅只读显示 name 与尺寸，无页面列表、背景编辑、尺寸编辑。C6 明确要求"页面（列表/背景/尺寸）+ 图层（列表/顺序/可见/锁定/透明度）"。
- `docs/specs/true-layers/`（无 security 报告）**security-reviewer 缺失**。改动触及 owner 隔离、输入校验、潜在 IDOR；契约 C7 明确"judge + security-reviewer 评审"，本轮仅有 judge。按评审规则，触及 auth/permissions/external input 时 security-reviewer 为强制项。
- **Micro-PR 纪律超限**：本轮 16 个代码/文档文件（不含截图），超 ≤12 文件上限。虽为任务 77–82 六合一的"全量重做"，仍应拆分或记录豁免。

### Nits
- `frontend/src/pages/TrueLayersPage.tsx:218-222` 撤销/重做仅 `notify("撤销已执行")` 假动作，无真实 history/undo 逻辑（C6 只要求折叠收纳，故不升级为 blocker）。
- `frontend/src/pages/TrueLayersPage.tsx:138-144` 左栏第四项为「文字」；契约 C6 字面为「工具（非 AI 工具条仍在画布上方）」，而 spec.md:26 与用户本次核对项 6 均为「文字」。契约与 spec/用户口径内部冲突，建议统一文档而非改代码。
- `backend/app/core/true_layers.py:11` `from typing import Any` 未使用。
- `backend/tests/test_true_layers.py:91-93` 深拷贝断言只验证"应用层 id != 模板层 id"，未验证两个应用层 id 互不相同。
- `backend/app/api/routes_true_layers.py:141-146` 单图层字节读取失败时静默 `continue`，最终仍返回合成图；契约"失败时不返回半成品"的语义宜明确化。
- `frontend/src/components/TrueLayerCanvas.tsx:60-70` locked 层画布上不可变换，但属性面板数字框仍可改其 x/y/width（锁定语义不一致）。

### Adversarial findings

**Skeptic — "assume it's broken"**
- 并发边界：`add_layer` 先 `get_document`（session A）再 `update_document`（session B, `with_for_update`），乐观锁靠 revision 兜底 ✓；但 `get_document` 对不存在文档会**隐式创建并 flush**，一次只读 GET 产生写，且迁移路径 `get_document` 内 `row.pages_json=...; flush` 也在 GET 中写库——读请求带副作用，异常/并发下行为需审视。
- 空/恶意输入：`width=1e9`/`height=1e9` 经 PUT 直达 `Image.new((w,h))`（routes:125-126）→ 内存耗尽；`background` 为任意对象传给 PIL 亦可能 500。无上限、无类型约束。
- 素材合成断链：前端 `addAssetLayer` 传 `src=a.asset_id`，composite 只在 `res:`/`bg-asset:` 前缀时直读，否则拼 `res:{asset_id}`（routes:140）。若素材实际存储键不同，素材图层在合成时被静默跳过（配合 Nits 第 5 条：不报错、出半成品）。此路径无任何测试。
- 文字层 opacity 写入 fill alpha 的语义在 RGB 画布 `convert("RGB")` 后是否等价于真透明度，未验证。

**Architect — "does it fit?"**
- 分层清晰：`core/true_layers.py` 承载模型/迁移/模板/合成逻辑，routes 仅做校验与 HTTP 映射，依赖单向 ✓。
- 但与既有 `routes_layers.py`/`edits/layers.py`（旧"操作结果堆叠"体系）并存，出现两套 layers API 与两套 LayerIn；契约要求"全量重做"，旧实现未下线，存在概念与维护双轨。
- `PUT document` 把整个 pages 数组暴露为裸 dict，绕过 `new_layer` 这一唯一校验/默认入口，破坏了"所有层都经 new_layer 规范化"的不变式——这是 B7 与迁移/合成问题的共同根因。
- Design notes 要求"所有 AI 工具作用于当前选中层"：左侧 AI 助手「执行」仅 `notify`，未接真工具调用，属占位；无选中层时禁用按钮 ✓（部分满足）。

**Minimalist — "what can die?"**
- `pointMode/onPointAdd`/`Circle` 点选模式：页面未接线，当前为死代码（要么接上、要么删）。
- `create_template` POST API 前端未使用，但契约 C2 明确要求，保留（非契约外）。
- `TemplateIn.pages` 的 `max_length=50`、`LayerIn` 的一堆默认值：部分属 YAGNI，但因契约 C1 要求"显式默认"，保留。
- 左手栏「文字」入口与「添加文字图层」是契约/spec 认可功能，非契约外代码。
- `_ensure_column` 幂等补列：迁移所需，保留。

### Verdict
- [ ] APPROVED
- [x] **CHANGES REQUESTED**

**结论**：真图层的"形"已具备（独立 Layer 结构、owner 隔离、revision 锁、深拷贝 apply、N 个 Konva Group 基本到位），但契约签字项存在 10 处 blocker：2 个系统模板不合规、合成缺 blend/format、Transformer 与对比滑杆缺失、画布与迁移零真实测试、PUT 输入校验缺口、@t6 面板功能不全、security-reviewer 缺席、micro-PR 超限。核心短板集中于 **C3/C4 功能未按契约实现** 与 **@t1/@t4 测试迁就（mock 画布、漏迁移）**。建议实现者按 B1–B10 修复后复审，并补跑 security-reviewer。

---

## 第二轮复审（2026-12-09，逐条验证 B1–B10）

**复审基线**：仍为未提交工作区改动；当前分支 `feature/agent-layer-eval`（非 master），相对本轮范围约 8 个 tracked 修改 + 9 个新增代码/测试文件 + 5 个规格/报告文件 + 1 张截图，约 **23 files / 1605 LOC**。按用户指示，B10「全量重做六合一、计划分 4 个提交」记为**已知偏差，不作为 blocker**。
**独立验证**：
- 后端全量 `python -m pytest -q`：**279 passed / 1 skipped**（`test_true_layers.py` 12 条全绿），与声明一致。
- `npm run lint`（`tsc --noEmit`）与 `npm run build`：绿；`ruff` 未安装，未独立执行。
- 本机 `npm test` 在 Node 20.16.0 + vitest 4.1.12 / Vite 8 下 **20 files failed / 0 tests**（runner 无法启动）。`HANDOFF.md:48` 已记录同类 judge/Node 环境差异、用户 Node 22 下通过；故不把此环境失败算作本轮代码 blocker，但本复审**未能独立复现 146 passed**。
- 真机 DOM/API 与控制台证据仍仅为口述，未见新增报告落盘。

**Stats:** 23 files, ~1605 LOC（B10 已知偏差）。
**Scenario → test（第二轮）:**
- @t1 → `test_t1_document_has_pages_and_rich_layers` ✓；`test_t1_add_layer_is_independent_element` ✓；`test_t1_revision_conflict` ✓；`test_t1_owner_isolated` ✓；`test_t1_legacy_migration` ✓；`test_t2_malicious_page_rejected` ✓
- @t2 → `test_t2_system_templates_have_three_layers` ✓（按 spec 非目标"只做 image/text"接受）；`test_t2_template_apply_deep_copies_layers` ✓；`test_t2_template_owner_isolated` ✓
- @t3 → `test_t3_composite_merges_visible_layers` ✓（弱）；`test_t3_composite_format_and_blend` ⚠（仅 200/422，**无像素断言**）；`test_t3_composite_rejects_foreign_layer_src` ⚠（只覆盖非 32hex 前缀，漏掉裸 id 双候选）；**blend/opacity 有效性的有效测试 → (MISSING)**
- @t4 → `TrueLayerCanvas.test.tsx` 三条真渲染分支 ✓（数量/顺序/隐藏/锁定/点位/对比遮罩）；**选中点击、拖动、Transformer 变换 → (MISSING)**；页面对比/点选接线 → **(MISSING)**
- @t5 → `TrueLayersPage.test.tsx` 素材单层 ✓ / 模板层组 ✓（API 层 mock 属边界，可接受）
- @t6 → `TrueLayersPage.test.tsx` 历史折叠/中文/四入口 ✓；**页面列表、宽/高/背景编辑、透明度、上移/下移 → (MISSING tests)**；页面列表实现 → **(MISSING)**
- @t7 → pytest ✓；vitest 环境差异见上；HANDOFF 未更新、本地提交未发生；security-reviewer 报告仍是首轮 S3/M2 原文，未见复检关闭报告

### B1–B10 closure check
- **B1 系统模板**：代码层闭合。`core/true_layers.py:166-185` 两个模板各 3 层且含 image+text；`list_templates:188-210` 按固定 uuid5 id 刷新 owner/pages_json；测试 `test_t2_system_templates_have_three_layers` 覆盖。C2 字面"≥3 个不同类型层"与 spec.md:40"shape 预留、先只做 image/text"仍有措辞歧义，按 spec 非目标接受。
- **B2 合成**：部分闭合。format 白名单、页面尺寸、LayerIn 几何上限、blend 分支和文字 rotation 代码已加入；但像素语义错误（见 Blocker 1），背景校验仍只是 `startswith("#")`。
- **B3 Transformer**：代码闭合、测试未闭合。组件已 attach Transformer 并写回 x/y/w/h/rotation；但测试 mock 不转发 ref，`onTransformEnd`/拖动/选中回调从未执行。
- **B4 对比/点选**：未闭合。组件有 `comparePos`/遮罩/点选点位，但页面 `:219-225` 未传任何相关 prop，也没有滑杆控件。
- **B5 测试**：部分闭合。不再整体 mock 画布；但只测渲染分支，不测交互和变换，未满足 C7"选中/变换"。
- **B6 迁移**：闭合。`test_t1_legacy_migration` 直接改 `layers_json` 后读回，断言 src/opacity。
- **B7 输入校验**：基本闭合。`LayerIn`/`PageIn` 强类型 + `Field` 上限 + 422 用例；`PageIn.id`、各 `image_id` 仍无长度上限，属残留 nit。
- **B8 面板**：部分闭合。宽/高/背景/透明度/上下移控件存在；页面列表仍缺，且新增控件零测试。
- **B9 security**：未闭合。文字旋转 clamp、system 哨兵、注册保留名、字段校验已改；但 A01 仍有可利用路径，M5 未处理，报告未复检（见 Blockers 5–6）。
- **B10 micro-PR**：按用户指示记录为已知偏差，不 blocker。

### Blockers
- `backend/app/api/routes_true_layers.py:166-216` + `backend/tests/test_true_layers.py:155-167` **C3 合成像素语义仍错，且测试不 bite**。RGBA 上直接 `ImageChops.multiply/screen/overlay` 后 `paste(merged, (x,y))` 不带 mask：我用 PIL 实探，透明层区域经 multiply 变成纯黑 `(0,0,0)`（screen/overlay 同理会污染背景）；文字层在 `continue` 前根本不走 blend；非旋转文字 `fill=(0,0,0,opacity)` 写入 RGBA 后再 `convert("RGB")`，opacity 被丢弃，实探结果仍是纯黑。`test_t3_composite_format_and_blend` 对文字层设置 `blend=multiply/rotation=30` 却只断言 200/JPEG/GIF 422，行为坏掉测试仍绿。违反 C3"opacity/blend/rotation 生效"。
- `frontend/src/components/TrueLayerCanvas.tsx:41-51,75-88` + `frontend/src/components/TrueLayerCanvas.test.tsx:6-18,26-59` **@t4 变换交互零有效测试**。测试 mock `Transformer`/`Group` 为普通 `<div>` 且不转发 ref，`trRef.current`/`nodes.current` 始终为空；`useEffect` attach 与 `onTransformEnd` 写回 x/y/w/h/rotation 的代码路径从未执行。测试标题写"点击可选中"却未触发点击，拖动回调也无断言。违反 C7"选中/变换"vitest 与 tests-bite 原则。
- `frontend/src/pages/TrueLayersPage.tsx:23,219-225` + `frontend/src/components/TrueLayerCanvas.tsx:17-20,53-58,97-98` **@t4 对比滑杆与点选模式仍非产品功能**。页面只传 `layers/width/height/background/selectedId/onSelect/onChange/zoom/srcMap`；`comparePos/pointMode/points/onPointAdd` 全未接，也没有滑杆 UI 或右键/点选入口。组件测试覆盖 prop 分支不等于页面可用；C4"保留对比滑杆与点选模式"未闭合。
- `frontend/src/pages/TrueLayersPage.tsx:23,233-243,254-289` + `frontend/src/pages/TrueLayersPage.test.tsx:49-85` **@t6 页面列表缺失且新控件无测试**。页面只取 `doc?.pages?.[0]`，C6 明确要求"页面（页面列表/背景/尺寸）"；宽/高/背景输入、透明度滑块、上移/下移按钮虽已写入 DOM，但 4 条页面测试只覆盖历史/中文/入口/素材/模板，未断言任何新控件或 `changePage`/`moveLayer` 行为。
- `backend/app/api/routes_true_layers.py:159-165,185-188` + `backend/tests/test_true_layers.py:170-181` **S1/A01 跨租户读取未真正修复**。裸 id 生成两个候选后只用 `any(owner_allowed(...))` 放行，却按候选顺序读取：我实测把受害者图放 `res:<32hex>`、攻击者图放 `bg-asset:<同 id>`，以攻击者 JWT 添加 `src=<裸 id>` 后合成返回 200，导出像素为受害者红色 `(255,0,0,255)`。另外默认 `owner_strict=False` 时 `owner_of() is None → owner_allowed=True`，无归属 key 同样放行（实测 200）。`test_t3_composite_rejects_foreign_layer_src` 只测 `res:secret-result` 这种非 32hex 前缀，漏掉真实攻击面。属 security blocker。
- `docs/specs/true-layers/progress/true-layers.security.md:3,47-51` + `backend/app/api/routes_true_layers.py`（全文） **security 门禁未闭环**。报告仍是首轮 `C0/S3/M2/D0` 原文，无复检/风险接受记录；M5"合成/图层写端点不受配额与限流保护"完全未动（全文无 `consume_quota`/rate limit）。用户称"2 moderate 已修"实际只覆盖 #4 的字段校验/错误映射，#5 仍 open。契约 C7 要求 security-reviewer 通过，当前不满足。

### Nits
- `backend/app/core/true_layers.py:17,213-219`：`SYSTEM_OWNER` 哨兵已生效，`security.py:79` 也保留 `system`/`__system__`；但 `routes_auth.py:27-32` 的 `RegisterIn._username` 未显式列出保留名，且无专门回归测试（现有 `test_register_rejects_reserved_username_casefold` 只测 `Demo`）。当前经 service 层返回 409，不构成漏洞。
- `frontend/src/pages/TrueLayersPage.tsx:250-251`：撤销/重做仍是 `notify` 假动作（与上一轮 nit 相同）。
- `backend/app/api/routes_true_layers.py:148-150`：composite 的 background 只校验 `startswith("#")`，未复用 `PageIn` 的 `^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$`；历史/直写脏数据仍可 500。
- `backend/tests/test_true_layers.py:83`：`__import__("json")` 写法怪异，建议顶部 `import json`。
- `backend/app/api/routes_true_layers.py:189-194`：src 读取失败或图片解码失败仍静默 `continue` 并返回合成图，"不返回半成品"语义未明确。
- `frontend/src/components/TrueLayerCanvas.tsx:126`：shape 层用灰色虚线占位，但 spec:40 说明 shape 为非目标；属可接受预留。

### Adversarial findings

**Skeptic — "assume it's broken"**
- 跨租户：裸 id 双候选 + 读取顺序错配已实测泄露；`owner_strict=False` 默认下无归属对象直接放行，比首轮更隐蔽。
- 图像正确性：透明像素参与 RGBA blend 后无 mask paste，multiply 出黑块、screen 出白块；非旋转文字 opacity 被 `convert("RGB")` 吞掉。
- 资源边界：LayerIn 几何上限已加，但历史 pages_json/系统模板刷新后的数据仍可能绕过；composite 里旋转 tile 虽 clamp 到 4096，文字 `content` 长串仍会让 `ImageDraw.text` 超出 tile 被裁剪（低危）。
- 错误路径：`src` 缺失/坏图静默跳过；`background` 脏值 500；`get_document` 的 GET 写副作用仍在（与上轮观察一致）。

**Architect — "does it fit?"**
- `comparePos/pointMode` 留在画布组件但页面无调用方，形成"有接口无入口"的双重真相；`TrueLayersPage` 只消费 `pages[0]`，多页模型在 UI 层未落地，和 C1/C6 不对称。
- Transformer 的 ref 逻辑依赖真实 Konva 节点属性，但测试 mock 丢弃 ref，生产代码与测试替身行为分叉；这会让 attach/transform 回归无人发现。
- 旧 `routes_layers.py`/`edits/layers.py` 真图层双轨继续存在；本次只新增 `/design` 路由，未在 `/editor` 替换旧链路，属"全量重做"范围外遗留。
- 依赖方向仍单向（routes → core → db/store），这点符合 Design notes。

**Minimalist — "what can die?"**
- `pointMode/onPointAdd`/`Circle` 与 `comparePos`/遮罩要么接到页面，要么删；当前是典型 YAGNI 悬空 props。
- `create_template` API 前端未用但契约 C2 明确要求，保留；`shape` 类型占位由 spec 明确，保留。
- 撤销/重做两个假按钮不对应任何场景，若 C6 只要折叠收纳，可移除或明确标灰。
- `_ensure_column`、系统模板刷新仍为迁移所需，保留。

### Verdict（复审最终）
- [ ] APPROVED
- [x] **CHANGES REQUESTED / BLOCKED**

**结论**：B1、B6、B7（基本）与 B10（已知偏差）可认为闭环；B2 只闭合了代码形状未闭合像素语义，B3/B5 的变换测试仍空，B4 仍未接页面，B8 仍缺页面列表与控件测试，B9 的 A01 与 M5/security 复检未闭环。共 **6 个 blocker**（其中 2 个为 security）。本机 vitest 因 Node 版本差异无法独立复现，按 HANDOFF 既有结论不作为代码 blocker。建议下一轮优先修：① ownership 候选必须"选中哪个就鉴权哪个"并收紧裸 id/unowned；② blend 在独立透明 tile 上做 alpha 合成后再贴回，文字 opacity 走同一路径；③ 把 Transformer/拖动/选中测试做成会真实触发回调的替身；④ 把对比/点选接到页面或删掉；⑤ 补页面列表与 @t6 控件测试；⑥ 补 security 复检报告与配额/限流。

---

## 第三轮最终复审（逐条独立验证本轮 6 项修复）

**复审基线**：仍为未提交工作区改动，分支 `feature/agent-layer-eval`（master 未动）；本轮范围 ≈16 个代码/测试/规格文件（B10 六合一 micro-PR 按用户指示为已知偏差，不 block）。
**独立验证手段**（不采信声明）：
- 后端 `python -m pytest -q` → **280 passed / 1 skipped**（真图层 13 条全绿）——复现声明。
- `npm run lint`（tsc --noEmit）与 `npm run build`（123 modules, built in 330ms）→ **绿**——复现声明。
- `npm test -- --run`：Node 20.16.0 + Vite 8 下 **20 files failed / no tests**（runner 无法启动）。与 HANDOFF 既有 Node 环境差异一致，本机**未能独立复现 149 passed**，按既有结论不作为代码 blocker。
- 像素语义：临时脚本经真实 API 合成半透明字（opacity=0.5, normal）并读回导出 PNG：`pure_black(0,0,0)=0`、灰像素 `(168,168,168)`×17、纯白 1,166,367 像素 → **实现正确**。
- A01：现实现逐候选 `get_bytes(k) is not None and owner_allowed(owner_of(k), user)` 后只读 `allowed[0]`；采纳 security 双身份像素复检（场景 A/B/C/G/H）为独立证据。

**Stats:** ≈16 files, ~1.3k LOC（B10 已知偏差）。

**Scenario → test（第三轮）:**
- @t1 → 5 条（含 `test_t1_legacy_migration`）✓
- @t2 → 模板三层 / 深拷贝 / owner 隔离 / 恶意页 422 ✓
- @t3 → composite 合并 / format+blend(仅状态码) / pixel semantics / A01 拒绝 ⚠（见 Blocker 1）
- @t4 → `TrueLayerCanvas.test.tsx` 4 条真交互（渲染顺序 / 点击 onSelect / 拖动 onChange / Transformer onTransformEnd 写回 / 隐藏锁定点位对比）✓；页面对比/点选接线 ✓
- @t5 → 素材单层 / 模板层组 ✓
- @t6 → 页面列表 / 宽高背景 / 透明度 / 上下移 / 历史折叠 / 中文 ✓
- @t7 → pytest ✓；vitest 环境差异见上；security 复检 APPROVED 附条件 ✓

### 本轮 6 项修复逐条验证
1. **合成像素语义** — 实现闭合：`_paste_blended` 对 normal 用 `alpha_composite`，对 multiply/screen/overlay 用 `Image.composite(effect, region, tile.getchannel("A"))` 以 alpha 为 mask，透明区不污染；文字层画透明 tile 后 `putalpha` 缩放 opacity，统一走该路径。**测试未闭合**（见 Blocker 1）。
2. **A01 跨租户** — 闭合：逐候选鉴权 + 存在性检查后只读本人 key；裸 id 双候选 + 显式他人前缀两条路径有测试；security 双身份像素复刻无法复现泄露。
3. **Transformer/交互测试** — 闭合：forwardRef 替身把 ref/回调透传给真实 `nodes.current`/`trRef.current`；`g.click()` 真触发 `onSelect("a")`，`dragend` 真触发 `onChange`，"变换"按钮真触发 `onTransformEnd` 写回 x/y/w/h/rotation。
4. **对比/点选接线** — 闭合：`tl-compare`/`tl-point-mode`/`tl-clear-points` 存在并传 comparePos/pointMode/points/onPointAdd 给画布，测试覆盖。
5. **页面列表与控件** — 闭合：多页列表 / 新增页 / 切换 / 宽高背景 / 透明度 / 上下移均有实现与测试。
6. **配额** — 闭合：composite/apply 先 `consume_quota(user,1)`，不足 429；security 实测。

### 原 6 blocker 闭合
- B1 ✓ / B2 ⚠（实现 ✓、测试 bite ✗，见下）/ B3 ✓ / B4 ✓ / B5 ✓ / B6 ✓ / B7 ✓（残留 nit）/ B8 ✓ / B9 ✓（M6 依用户 + security 既有约定 non-blocking）/ B10 已知偏差。

### Blockers
- `backend/tests/test_true_layers.py:172-188`（及 `:157-169`）**B2 测试 bite 未真闭合；@t3 / C3 "opacity/blend/rotation 生效" 仍无有效像素断言**。用户声称 `test_t3_composite_pixel_semantics` "像素级断言半透明字不纯黑、透明区域不被污染"，实则不成立：我用 1080×1080 白底 + 黑色 "X" 实测 `dark=24`，两条断言 `0<dark<500`、`any(p==(255,255,255))` **全部通过**——即把 opacity 退回 1.0（纯黑字）或回退到旧错误实现，测试仍绿。`any(white)` 只要一个白像素即过；该用例 blend=normal，非 normal blend 的透明区污染根本不触发；`test_t3_composite_format_and_blend` 虽设 blend=multiply/rotation=30 却只断言 200/JPEG/GIF422，**零像素断言**。实现本身正确（我已真实 API 复验 pure_black=0），但上一轮 B2 点名的"行为坏掉测试仍绿"在测试侧未修复。最小闭合：断言 `pure_black==0` 且存在灰像素；并为 multiply/screen/overlay 透明区补一条像素断言。

### Nits
- `routes_true_layers.py:48,66`：`PageIn.id` 与各 `image_id`/`src` 仍无 `max_length`（M4 残留），历史脏数据可致 pages_json 膨胀，非本轮契约违背。
- `routes_true_layers.py:204-205`：带前缀 src 未做 `^((res|bg-asset):[0-9a-f]{32})$` 白名单（`res:nothex`/`res:../x` 在 owner_strict=False + 内存命中时可 200），security 定 Low/纵深缺口，non-blocking。
- `routes_true_layers.py:215-218,224-226`：src 解码失败/缺图静默 `continue`，"不返回半成品"语义仍弱。
- `TrueLayersPage.tsx:278-280`：撤销/重做仍为 notify 假动作（多轮 nit）。
- `TrueLayerCanvas.test.tsx:24-30`：Transformer 替身 `nodes()` 不接收 setNodes，attach 逻辑本身（锁定层不 attach）无断言，仅由 `data-draggable=false` 间接覆盖。
- 真机全链路与"console 0 业务错误"仍为口述 + 首轮截图，无新增 DOM/API 报告落盘（与前两轮一致，不 block）。

### Adversarial findings

**Skeptic** — 像素测试反例已确证（见 Blocker 1）；A01 双候选读取顺序经 security 双身份像素复刻封死；M6 `owner_strict=False` 下无归属对象宽松放行属既有全局约定，security 定 non-blocking、用户已接受；composite 对旋转 tile 有 clamp，几何 DoS 已封。

**Architect** — 依赖方向 routes→core→db 单向 ✓；`comparePos/pointMode` 已从"有接口无入口"变为页面接线 ✓；旧 `routes_layers.py`/`edits/layers.py` 双轨仍存（全量重做范围外）；`get_document` GET 写副作用仍在（可接受）。

**Minimalist** — create_template API 前端未用但 C2 明确要求，保留；shape 占位/撤销重做假按钮按 spec/C6 处理，保留（nit）；无契约外新增死代码。

### Verdict（第三轮最终）
- [ ] APPROVED
- [x] **CHANGES REQUESTED / BLOCKED**

**结论**：本轮 6 项修复中，A01 跨租户、Transformer 交互测试、对比/点选接线、页面列表与控件、配额共 5 项独立复核确认真闭合；合成像素语义的**实现**经真实 API 复验正确，但用户作为核心证据的 `test_t3_composite_pixel_semantics` **并不 bite opacity**（纯黑字实测通过），非 normal blend / rotation 仍零像素断言——上一轮 B2 的"行为坏掉测试仍绿"在测试侧未闭合。security 复检 APPROVED 附条件（M6 owner_strict 为既有约定、用户已接受），B10 为已知偏差。故剩余 **1 个 blocker**（B2 测试 bite）。补两条像素断言即可转 APPROVED。

---

## 第四轮复审（B2 恒真根因诊断）

**结论**：第三轮剩余唯一 blocker（B2 测试 bite）进一步定位：`test_t3_composite_pixel_semantics` 用 content="X" 的抗锯齿字形做图层，字形 alpha 边缘无 255 实心核心，`pure_black==0` 在 opacity=0.5 与 1.0 两态下均成立（恒真）；把 `_paste_blended` 的 opacity 强制回 1.0，测试仍 PASS。实现像素语义正确，但测试不 bite，维持 BLOCKED。最小修复：改用实心黑块（alpha=255）使 `pure_black==0` 可失败。

## 第五轮最终复审（唯一 blocker 闭合）

**复审基线**：仅 `backend/tests/test_true_layers.py` 改动，实现代码未动；未提交工作区，分支 `feature/agent-layer-eval`（master 未动）。

**独立验证**（内存 monkeypatch，不采信声明、不落盘）：
- mutation A：`_paste_blended` 强制 opacity=1.0 → `test_t3_composite_pixel_semantics` **FAIL**（3600 纯黑像素）；
- mutation B：替换为吞 alpha 的错误实现 → 同测试 **FAIL**（3600 纯黑像素）；
- 未 patch 时 PASS → 测试 bite 成立，第四轮恒真根因消除。
- blend/format 回归：错误实现下 `test_t3_composite_format_and_blend`（multiply 污染 9288 黑块）、`test_t3_composite_blend_pixel_semantics[screen]/[overlay]` 均 **FAIL**，bite 保持。
- 全量：`python -m pytest -q tests/test_true_layers.py` → **17 passed**；`python -m pytest -q` → **284 passed / 1 skipped**。
- `_lint_out.txt` 残留已删除（git status 确认）。
- coverage：pytest-cov 未安装，未独立复核（沿用前轮 non-blocking 结论）。

**Scenario → test**：@t3 → pixel_semantics ✓（mutation A/B 均 FAIL）／blend 四参数 ✓／format ✓。

### Verdict（第五轮最终）
- [x] **APPROVED**

**结论**：第四轮唯一 blocker 已闭合——`test_t3_composite_pixel_semantics` 改用实心黑块后，两处独立 mutation（opacity=1.0、吞 alpha）均使其 FAIL，bite 成立；blend 四参数与 format 测试 bite 回归通过；后端全量 284 passed / 1 skipped。实现代码未动、无新增范围。**0 blocker，转 APPROVED**。
