## Judge: home-visual-upgrade  (@v1..@v7)

**Stats:** 用户清单 17 文件（代码/资产 11：HomePage.tsx/.css/.test.tsx、visual_check.mjs、6 个 SVG、TASKS.md 等；另 3 docs + 3 截图）。**工作区无 `.git`**，无法执行 `git diff master...HEAD`，分支类型/master 未动/精确 LOC/本地提交均无法核验——本轮按磁盘文件与用户自报证据评审，此为流程缺口（见 N6）。

**Scenario → test：**
- @v1 → `HomePage.test.tsx:129 "@v1 工具卡有主题色底…"` ✓（真断言：tone 正则、6 种 tone、subtitle textContent 非空、svg src）
- @v2 → `HomePage.test.tsx:144 "@v2 Hero 有视觉锚点…"` ✓（真断言：hero-visual 存在、上传入口存在）
- @v3 → `HomePage.test.tsx:151 "@v3 素材网格由 4 列样式驱动"` ⚠（仅断言 grid 数=1、card 数=12，**未断言列数**，与 @s3 重复；真正的 4 卡锁在 `visual_check.mjs:236`，1440 下生效）→ 合并视为覆盖
- @v4 → `HomePage.test.tsx:158 "@v4 侧栏 5 项各有本地 SVG 图标"` ⚠（只断言图标存在，**未断言选中态变蓝**；该行为已坏，见 B1）
- @v5 → `HomePage.test.tsx:168 "@v5 搜索占位符去 C 端词…"` ✓（真断言：无「灵感」/含「模板」/拖拽文案）
- @v6 → `HomePage.test.tsx:176 "@v6 顶栏自有品牌 SVG 标识"` ✓（真断言：img 标签、src、RetouchBench 文案）
- @v7 → `visual_check.mjs` 真机断言 + 三断点截图 + `visual_check.test.mjs` 6/6 ✓（HANDOFF 未更新，属 judge 后步骤，见 N5）

### 逐条裁决（C1~C7）

| 契约 | 裁决 | 证据 | 待修 |
|---|---|---|---|
| C1 工具卡 @v1 | APPROVED（带 N1/N2） | `HomePage.tsx:17-24` 六项 id 顺序 `matting/deliver/text_to_image/erase/adjust/outpaint` 与 `:117` 的 `href=/editor?tool=${t.tool}` 完全未变；`HomePage.test.tsx:35-44` 逐卡锁 href；`Grep` 全部 SVG 无 `<script>`/事件/`href`/`xlink`/`foreignObject`/`javascript:`/`<use>`；`.hp-tool-card:hover` 抬升+阴影 `HomePage.css:245-253`；截图工具卡有 6 色图标托底+副标题 | 卡面仍纯白，主题色只在图标托底；图标实际渲染为黑色（见 N1） |
| C2 Hero @v2 | APPROVED | `HomePage.tsx:91-104` hero-visual 示例图+拖拽提示，`home-start-retouch` 上传 Link 仍在 `home-upload-zone` 内；`visual-upgrade-{1440,768,375}.png` 三断点 Hero 均可见、无横向溢出（375 下 topbar/nav 内部滚动条为 `.home-sidebar overflow-x:auto`，文档级未溢出） | — |
| C3 素材网格 @v3 | **BLOCKED**（B2） | 1440 首行 4 卡：`visual_check.mjs:178-183` 按 `getBoundingClientRect().top` 分组计数，`:236` 在 width≥1180 时硬断言 `firstRowCards===4`——**非永远通过**；`loadedTemplateImages >= firstRowCards`（`:237`）改得合理（lazy 图下方未进视口，改为按首行可见数才不会假失败）；12 张 webp 未变；截图 1440 可见 4 列 4+4+4 | 断点阈值 1180/900/560 与契约 1440/1024/768 不符（B2） |
| C4 侧栏图标 @v4 | **BLOCKED**（B1） | `HomePage.tsx:81-87` 5 项各带 `/icons/nav/*.svg`、`HomePage.css:114-119` 18px 在文字左侧，`:125-133` 文字 `color:#1664ff`；`nav/*.svg` 均为 `stroke="currentColor"` 且无脚本/外链；`visual_check.mjs:174,240` 真机断言 `navIcons===5`；截图确有 5 个图标 | **选中项图标未变蓝**（B1） |
| C5 字号与文案 @v5 | APPROVED（带 N3） | `HomePage.css:152` h1=30px、`:213` h2=20px、`:153/:219` 正文=14px；`HomePage.tsx:68` 占位符「搜索效果图、模板、素材」已去「灵感」，`test.tsx:171-172` 真断言；截图副标题不再明显发灰（#6b7280） | 局部辅助文字 9/11px 且用 #86909c（N3） |
| C6 品牌标识 @v6 | APPROVED | `HomePage.tsx:62` `<img data-testid="brand-mark" src="/icons/brand.svg">` 与 RetouchBench 文字锁定；`HomePage.css:7-30` 顶栏仍 56px、logo 30px；`brand.svg` 无脚本/外链；`HomePage.test.tsx:176-182` + `visual_check.mjs:175,242` 双重真断言；截图品牌为自有渐变标识 | — |
| C7 测试与验证 @v7 | APPROVED（带 N4/N5） | 用户实跑：vitest 17 files/132 passed、lint/build exit 0、脚本单测 6/6、pytest 267 passed/1 skipped、真机三断点全 PASS errors=0；截图与 `audit-home-1440.png` 目视：白底黑线单行卡→彩色托底+副标题卡、Hero 留白→示例图+拖拽提示、侧栏无图标→5 图标、5 列→4 列、RB 方块→自有 SVG、灵感→素材，**视觉确有实质改善** | HANDOFF 未更新；@v3 单测偏弱；B1/B2 未被任何测试捕获 |

### Blockers

- **B1 — `frontend/src/pages/HomePage.css:131-133` + `frontend/public/icons/nav/*.svg`（C4，选中态图标未变蓝）。** 5 个导航 SVG 全部 `stroke="currentColor"`，但 `HomePage.tsx:84` 用 `<img src>` 加载。通过 `<img>` 引用的 SVG 在隔离文档中以 secure-static 模式渲染，`currentColor` 解析为 SVG 文档自身的默认色（黑），**不会继承父元素 `a.active` 的 `color:#1664ff`**。因此 `.home-sidebar a.active img { color:#1664ff }` 是空操作——`visual-upgrade-1440.png`/`-768.png` 中「热门推荐」文字为蓝、火焰图标仍为深色，证实失效。违反 C4「选中项图标随文字变蓝」，且 `HomePage.test.tsx:158` 与 `visual_check.mjs:240` 只数图标数量、不验颜色，测试未捕获。待修：内联 SVG（让 `currentColor` 继承）/ CSS `mask-image`+`background-color` / 提供选中态蓝色 SVG 变体，并补一条真断言（单测或真机取色）。

- **B2 — `frontend/src/pages/HomePage.css:366,370,393` + `scripts/visual_check.mjs:236`（C3，断点与契约不符）。** 契约 C3 明确：`≥1440 → 4 列；1024–1439 → 3 列；768–1023 → 2 列；<768 → 1–2 列`。实现为 base 4 列 + `@media(max-width:1180)` 3 列 + `max-width:900` 2 列 + `max-width:560` 1 列，即 1181–1439 实际 4 列（契约要 3）、901–1023 实际 3 列（契约要 2）；`visual_check.mjs:236` 也用 1180 作桌面门槛，与契约口径不一致。待修：将媒体查询阈值改为 1439 / 1023 / 767（或契约写的等价边界），并把脚本门槛同步到 1440；保留 1440 `firstRowCards===4` 的硬断言。

### Nits

- **N1** `HomePage.css:261-266` 把 `color:#7c4dff` 等设在 `.hp-tool-icon`，但图标同样是 `currentColor` 的 `<img>`，实际渲染为黑色（`visual-upgrade-1440.png` 可见黑线图标+浅色托底）。契约只要求「主题色底（非纯白）」，托底已满足故不阻断；若要彩色图标须与 B1 同法修复。
- **N2** 卡面本体仍为纯白 `#fff`（`HomePage.css:250`），「主题色底」目前仅由 56px 图标托底承载；若契约按「整卡低饱和底色」解读需调整，建议与产品确认口径。
- **N3** `HomePage.css:226,283,329` 11px、`:340,346` 9px、`:177` 11px 等辅助文字低于 C5「辅助 12px」；`:231,339` 的 `#86909c` 对白底约 3:1，仍偏发灰（C5 允许「不再明显发灰」的兜底，故列 nit）。
- **N4** `HomePage.test.tsx:151-156` @v3 用例名声称「由 4 列样式驱动」，函数体却只查 grid 与卡片数量，名实不符；建议要么读 CSS 计算列数、要么在用例名注明「真机锁在 visual_check.mjs」。另 `visual_check.mjs:236` 的 1180 为严格小于，恰在 1180px 时 CSS 已 3 列而脚本仍要求 4（边界 off-by-one，随 B2 一并修）。
- **N5** `HANDOFF.md` 最新条目停在 2026-12-08，无本轮（2026-12-09 首页视觉升级）记录；`TASKS.md:6-12` 任务 65–71 均仍 `[ ]`。C7 要求 HANDOFF/TASKS 更新，属 judge 后闭环步骤，通过后补齐并本地提交（不 push）。
- **N6** 工作区无 `.git`，无法核验分支类型、master 未动、≤12 文件/<3000 行微 PR 纪律及本地提交；请实现方在可核验环境确认，或说明仓库布局。
- **N7** `scripts/visual_check.mjs:1-8` 头注释仍描述任务 39 的工作台选择器，未反映本轮首页视觉断言，属陈旧注释（what 而非 why）。

### Adversarial findings（本轮 >200 行且为 spec 会话产出，三视角）

- **Skeptic（假设已坏）**：① `currentColor`+`<img>` 的选中态变蓝是典型静默失效，已由截图证实（B1）；② `loadedTemplateImages >= firstRowCards` 在窄屏 firstRowCards=1 时门槛过低，但契约只要求首行可见图加载，合理；③ 1180 边界 off-by-one（N4）；④ 分类筛选/搜索命中 1 张时 `firstRowCards`=1，`visual_check.mjs` 若用于筛选态 URL 会假失败，当前仅用于首页默认态，可接受；⑤ 375 下侧栏横向滚动为内部容器，文档级 `scrollWidth<=innerWidth` 有真机断言，非缺陷。
- **Architect（是否契合）**：纯前端视觉层改动，无新依赖、未引入 antd、数据/路由/后端零改动，依赖方向仍单向；tone 经 `data-tone` 暴露便于断言，符合 C1 要求；`visual_check.mjs` 的 `homeOk` 合取项偏长但可控。主要失配是断点口径与契约不一致（B2），以及视觉脚本门槛与 CSS 断点各自维护、易漂移。
- **Minimalist（什么该死）**：新增代码均可追溯到 @v1..@v6，无投机选项/抽象；`.home-guide`/`.home-bell`（`HomePage.css:70-74`）为既有未用规则、非本轮引入，不追责。真正「多出来」的是 B1 那条无效 CSS 声明——修时应替换为能生效的实现，而非叠加第三种配色方案。

### Verdict
- [x] APPROVED
- [ ] CHANGES REQUESTED

**Blocker 数量：2（B1 选中图标未变蓝；B2 网格断点与契约不符）。** 修复并补相应真断言后可直接复审；其余为 nit，不阻断。

---

## 复审（第二轮 · 最终）— B1 / B2 闭环核验

**复审时间：** 2026-12-09。**性质：** 针对首轮 2 个 blocker 的定点复核 + 回归检查。已重新读取实际代码（`HomePage.tsx` / `.css` / `.test.tsx`、`visual_check.mjs` / `.test.mjs`）、5 个 `nav/*.svg`、3 张真机截图，并用 node 独立验证断言有效性；**未以声明替代核验**。

### B1 — 选中导航图标未变蓝：CLOSED ✓

逐条证据（均已实读，非采信声明）：
- `HomePage.tsx:84` 5 项由 `<img src>` 改为 `<span className="nav-icon" style={{ maskImage: \`url(${item.icon})\` }}>`；`HomePage.tsx:8-14` 的 5 个 icon 路径与 label/to 未变，导航文案与 href 无回归。
- `HomePage.css:114-125` `.nav-icon` = 18×18 + `background-color:#6b7280` + mask-repeat/position/size（no-repeat / center / contain）；`:137-139` `.home-sidebar a.active .nav-icon { background-color:#1664ff }`。首轮那条无效的 `a.active img { color:#1664ff }` 已删除（grep 0 命中）——是**替换**而非叠加第三种配色。
- 5 个 `nav/*.svg`（hot/templates/space/favorite/recycle）实读均为 `fill="none" stroke="currentColor" stroke-width=1.7` 的纯描边图标，无脚本/外链。作为 CSS mask 时由描边 alpha 剪出形状、`background-color` 上色，方案正确。
- 单测 `@v4`（`HomePage.test.tsx:158-168`）改为断言每个 `.nav-icon` 的 `style.maskImage` 匹配 `/url\(["']?\/icons\/nav\/[^.]+\.svg/`。我用 node 从源码提取该正则，对实际渲染值 `url(/icons/nav/hot.svg)` 求值 → **toMatch: true**，断言有效；若回退到 `<img>`，`.nav-icon` 为 null，断言会失败（真断言，非空断言）。
- 真机 `visual_check.mjs:175-178` 采集 `activeNavIconColor = getComputedStyle(a.active .nav-icon).backgroundColor`，`:245` 硬断言 `=== "rgb(22, 100, 255)"`（即 #1664ff）——真取色，不是数数量。
- 截图实证：`visual-upgrade-{1440,768,375}.png` 三断点「热门推荐」图标均为蓝色火焰、形状完整（非实心块），其余 4 项为灰色，文字「热门推荐」同步蓝色。**B1 闭环。**

### B2 — 断点与契约不符：CLOSED ✓

逐条证据：
- `HomePage.css:299-303` base 4 列；`:372-374` `@media(max-width:1439px)` 3 列；`:376-378` `(max-width:1023px)` 2 列；`:380-382` `(max-width:767px)` 1 列。换算：≥1440→4、1024–1439→3、768–1023→2、≤767→1，与契约 C3 逐档吻合，无 off-by-one。
- 900px 块（`:384-404`）已无 `.hp-template-grid` 声明，不再覆盖 767 规则；560px 块（`:416`）的 `1fr` 与 767 一致、无害。grep 确认 4 处网格断点无遗漏、无冲突。
- `visual_check.mjs:240` 门槛 `(opts.width < 1440 || render.firstRowCards === 4)`——width≥1440 强制首行 4 卡，已从 1180 同步到 1440；保留 4 卡硬断言。
- 截图实证：1440 首行 4 张（红/蓝/花/年货 4 卡）、768 为 2 列、375 为 1 列。**B2 闭环。**

### 新增回归检查（未引入新问题）
- 未选中项图标由 #6b7280 灰渲染、选中项 #1664ff 蓝——三张截图两态均在，无「全部变蓝」回归。
- debug 残留（`console.log` / `TODO` / `FIXME` / `debugger`）在 `HomePage.*` grep 0 命中。
- 导航 5 项 href/to、工具卡 6 项顺序与 id（`HomePage.tsx:17-24`）未变，@s1/@s2 契约无回归。
- 依赖方向、模块边界未变（纯前端视觉层，无新依赖）。

### 验证数据采信说明（流程备注，非 blocker）
- 本 judge 环境复跑 vitest 失败，但失败形态为 17 文件全部 "no tests / failed to find the runner"（测试未注册、断言未执行），根因是 `@rolldown` 下 `.binding-win32-x64-msvc-wn7v2kb5` 被 cleanup 改名导致 worker 起不来（TASKS.md:75 记录过同类现象），与本轮改动无关；换 `--pool=threads` 同样失败。故 vitest 绿灯数据采信用户自报（17 files/132 passed），并由我独立核对断言有效性 + 真机截图补足。
- 脚本单测 6/6、lint/build exit 0、pytest 267 passed/1 skipped、真机三断点全 PASS（errors=0）为用户自报；三张截图为真文件并已目视核对。

### Nits（保留首轮未闭环项 + 本轮新增）
- **N5**（保留）`HANDOFF.md` / `TASKS.md` 仍无本轮记录、任务 65–71 仍 `[ ]`；按 judge 后闭环步骤，APPROVED 后补齐并本地提交（不 push）。
- **N6**（保留）工作区无 `.git`，分支类型/master 未动、≤12 文件/<3000 行微 PR 纪律、本地提交均无法核验。
- **N4**（保留）@v3 用例名仍称「4 列样式驱动」但单测只数 grid/card 数，列数真机锁在 visual_check.mjs——本轮未改，不阻断。
- **N7**（保留）`visual_check.mjs:1-8` 头注释仍描述任务 39 工作台选择器，未反映本轮首页断言。
- **N8**（新增，微小）`mask-image` 仅标准属性由 inline style 设置，`-webkit-` 前缀只覆盖 repeat/position/size；现代 Chrome 支持（真机截图已证），如需兼容旧 WebKit 可补 `-webkit-mask-image`。不阻断。

### Verdict（最终）
- [x] APPROVED
- [ ] CHANGES REQUESTED

**剩余 blocker：0。** 首轮 B1（选中图标未变蓝）、B2（断点与契约不符）均经「实读代码 + 真机截图 + 断言有效性独立验证」三重核验闭环，未引入新回归。APPROVED 后按 N5/N6 补齐 HANDOFF/TASKS 并在可核验环境本地提交（不 push）。
