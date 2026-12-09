# TASKS

## 当前状态（2026-12-09）
- **已做**：任务 01–118 全部 `[x]`；本轮 116–118「空白画布无上传提示 + 文字素材拖入并拖动」浏览器三断点 3/3 pass。
- **未做**：无（待做队列已清空）。
- **已知偏差（non-blocking）**：笔画抠图批次 14 文件 > micro-PR ≤12 上限；通用 visual_check 对空态 /editor 仍因无画布/缩放条判 false。

## 待做队列（2026-12-09，用户截图反馈：空白画布不要上传提示；文字素材是图层且可拖动）
> 用户已在空间创建/拖入文件，编辑器中间仍显示「先上传一张商品图」，且文字素材放进来后不能拖动。上传商品图只应发生在「我的空间」。

- [x] **116 空白画布**：`BeforeAfterSlider` 无原图/结果图时渲染透明棋盘格 `canvas-blank`，移除中心上传按钮与示例提示；同步更新 `BeforeAfterSlider.test.tsx` 与 App 首屏/右侧标签测试为新契约。
- [x] **117 文字层可拖动**：`EditorPage` 文字覆盖层支持指针拖动改 x/y（位置随文件 localStorage 持久化）；素材卡/快捷样式 `draggable`，画布宿主 `onDragOver/onDrop` 按落点创建独立文字层；App.test 红灯 1 条→绿。
- [x] **118 真机与收尾**：CDP 在 `/editor` 验证空白棋盘格、无中心上传提示、拖入文字落点 220/170、真实鼠标拖动后 280/210、console 0，1440/768/375 三断点 3/3 pass；证据 `docs/evidence/blank-drag-{1440,768,375}.png` + `blank-drag-check.json`；前端 21 files/187 passed、lint/build 绿。

## 待做队列（2026-12-09，用户要求：我的空间做中转，创建/点击进编辑空间，再次打开继续编辑）
> 参照羚珑 `/created` 页面：左侧导航 + 搜索 + 新建/导入 + 分类 tab + 文件网格；点击文件才进入对应编辑页。

- [x] **113 后端按 id 取图**：新增 `GET /api/images/{image_id}`（键白名单 + JWT + owner 校验，非法 404），前端 `fetchImageUrl`；TDD 红灯→绿（本人 200、未登录 401、他人 404）。
- [x] **114 我的空间中转页**：新增 `SpacePage.tsx`（`/space`）与样式：侧栏、搜索、导入文件、新建文件（空白 PNG）、新建文件夹占位、全部/模板/素材/其他 tab、带缩略图的文件网格；点击上传文件跳 `/editor?image=<id>`；首页与编辑页加入口。App.test 3 条红灯→绿。
- [x] **115 编辑页深链恢复与真机验证**：`EditorPage` 读 `?image=` 取回原图并激活；文字覆盖层按 image id 存 localStorage，重新打开自动恢复并选中（顶部样式栏直接可见）；修复文字层被 Konva 画布遮挡（z-index 4）；CDP 浏览器走「新建→进编辑→加文字→返回空间→再次打开」全流程，1440/768/375 三断点 3/3 pass（原图 blob、文字可见、样式栏、console 0），证据 `docs/evidence/space-{hub,reopen}-*` + `space-flow-check.json`；全量前端 186 passed、后端 313 passed/1 skipped、lint/build 绿。

## 待做队列（2026-12-09，用户浏览器截图：/editor 文字仍是旧单按钮，上一轮只改了 /design）
> 用户明确质疑「你视觉验证了？」——截图 URL 是 `/editor`。必须在该页真机浏览器验证，不能再拿 /design 证据冒充。

- [x] **110 /editor 文字素材库**：复用 `textMaterials.ts`，`ed-panel-text` 改为可搜索素材库（4 快捷 + 5 组 11 素材），点击素材在画布创建可见文字并选中，空态可添加；TDD 红灯 2 条→绿。
- [x] **111 /editor 画布顶部文字样式栏**：选中文字时 `.workspace-toolbar` 的原裁剪工具组替换为样式栏（内容/字体/字号/B/I/U/颜色/对齐），实时改变画布文字；Konva 非文字层不受影响。
- [x] **112 浏览器真机调试**：CDP 在 `/editor` 打开并点击 6 项竖栏中的「文字」，核对 5 组 11 素材、搜索「爆款」过滤剩 2、点击素材后画布红字出现且顶部切换到样式栏、字号 72/颜色 #f53f3f/居中实时生效；1440/768/375 三断点 3/3 pass、console 0；证据 `docs/evidence/editor-text-{1440,768,375}.png` + `editor-text-check.json`；前端 21 files/183 passed、lint/build 绿。

## 待做队列（2026-12-09，用户截图反馈：文字=各种文字素材，选中后顶部改为文字样式栏）
> 目标页 `/design`（真图层编辑器）。左侧文字 tab 原为「添加文字图层」单按钮，顶部无文字样式栏；本轮补素材库与样式栏，并修复连续编辑 revision 409。

- [x] **107 后端文字样式字段**：`LayerIn` 增 font_family/font_size/font_weight/font_style/text_decoration/color/align（白名单与 hex 校验），`new_layer` 保留安全默认值；先加 2 条红灯测试（样式持久化、非法颜色 422）再实现。
- [x] **108 文字素材库与顶部样式栏**：新增 `frontend/src/data/textMaterials.ts`（4 快捷样式 + 11 个素材 / 5 分组 + 搜索）；`/design` 文字 tab 改为可搜索素材库，点击素材创建带样式文字层并自动选中；画布上方在选中文字层时显示内容/字体/字号/B/I/U/颜色/对齐工具栏，Konva Text 应用全部样式。
- [x] **109 连续编辑串行化与真机验证**：`TrueLayersPage` 增 docRef + saveQueue，本地递增 revision 串行写回，消除快速改样式 409（新增回归锁）；CDP 1440/768/375 上传图→文字素材→搜索→选「爆款简洁纸品」→改字号 72/颜色 #f53f3f/居中，核对 5 分组 11 素材、过滤生效、样式栏出现、后端持久化字段正确、canvas 存在、console 0，3/3 pass；证据 `docs/evidence/text-style-*`；全量前端 181 passed、后端 312 passed/1 skipped、lint/build 绿。

## 待做队列（2026-12-09，用户澄清：模板=拆好图层的图，补真实数据并真机验证）
> 用户提供羚珑成品海报截图（多层文字/产品/装饰），明确“模板是指拆好图层的图”。上一轮内置模板只是 3 层占位，本轮补一组 8 层真实模板并在浏览器验证拖入组合。

- [x] **104 TDD 补分层模板数据**：`backend/tests/test_true_layers.py` 先加「灭菌促销主图 ≥6 层、≥3 张真实图片层 + 3 个文字层」与「新增内置模板被逐条补插」红灯；`true_layers.py` 增 `灭菌促销主图`（4 图片层 + 4 文字层，同源静态路径）并把内置模板初始化改为按 id upsert。
- [x] **105 前端资源与展示**：生成 `frontend/public/template-layers/{blue-badge,red-badge,product-bottle}.png`（带文字徽章、透明产品瓶）；`TrueLayersPage.tsx` 的 `loadThumb` 对同源 `/...` 静态层直接引用、不走素材 API；文字层行显示文案预览；前端新增红灯测试确认不请求素材接口且缩略图 src 正确。
- [x] **106 真机视觉验证与收尾**：CDP 1440/768/375 打开 `/design` 上传图片→选「灭菌促销主图」→确认 8 层行、4 张图片 naturalWidth>0、文案预览，拖入一层后 8→9，console 0，3/3 pass；截图与参照目视核对（蓝色 99.9% 徽章、红色 SALE 角标、透明产品瓶、文字层）；证据 `docs/evidence/layered-template-*`；全量前端 178 passed、后端 310 passed/1 skipped、lint/build 绿；临时脚本已清理。

## 待做队列（2026-12-09，用户截图反馈：/editor 仍是横排标签，要做竖向侧边按钮切换）
> 用户截图证明当前 `/editor` 左侧是「工具控制台 + 横排 工具/模板」，与羚珑参照的竖向 6 项不一致；上一轮只改了 `/design`。本轮目标：`/editor` 增加 56–64px 竖向导航（模板/文字/素材/工具[AI]/团队/我的），点击切换左侧面板；工具面板保持原工具控制台，模板套用后仍切回工具。模式 B 小功能 TDD，真机三断点必验。

- [x] **101 TDD 实现 /editor 竖向 6 项导航与面板切换**：`EditorPage.tsx` 增 `ed-left-*` 竖栏与 `ed-panel-*` 面板；tools 保持 `ToolConsole`、templates 保持 `TemplateLibrary`、text 显示生成类入口、assets 复用 `AssetLibrary`、team 占位、mine 显示账号与图片数；`app.css` 改四列布局 + 窄屏横向按钮条；App.test 红灯 2 条→绿，隐藏面板改为按需挂载以消除 401。
- [x] **102 真机视觉验证**：CDP 1440/768/375 打开 `/editor`，逐项点击 6 个按钮核对 `aria-selected`、面板可见性、竖栏 56px（窄屏 58/68px 横条）、选中图标 `rgb(22,100,255)`、mask 图标 6/6、console 0；3/3 pass，证据 `docs/evidence/editor-side-nav-{1440,768,375}.png` + `editor-side-nav-check.json`，截图与参照并排目视一致。
- [x] **103 收尾**：前端 21 files/177 passed、lint/build 绿；后端本轮无改动（沿用上轮 308 passed/1 skipped）；HANDOFF/TASKS 更新、本地提交（不 push）。

## 待做队列（2026-12-09，用户截图反馈：模板/文字/素材 + 模板图层拖拽组合）
> 用户截图为竖向 6 项导航：模板 / 文字 / 素材 / 工具（AI badge）/ 团队 / 我的，并明确「模板的概念是分好图层的图片，在这个画图上可以拖拽不同的图层进行组合」。目标页 `/design`（真图层编辑器，已有模板/素材/文字/抠图四入口与 Konva 多元素画布）；`/editor` 是工具结果编辑器，不在本轮范围。模式 A，白名单见 `docs/specs/template-layer-composition/spec.md`。

- [x] **97 设计工件**：`.impeccable.md` 视觉上下文 + `docs/specs/template-layer-composition/{spec,contract,features}.md|json` 落盘；C1–C7 / @n1..@n6 + @b1..@b5；白名单 12→14 文件（安全补丁补记）。本任务不动代码。
- [x] **98 左侧 6 项导航与面板**：`LeftTab` 扩为 templates/text/assets/tools/team/mine/matting（matting 保留为工具面板内入口，legacy `tl-left-matting` 与 `.tl-left-icon` 不破）；工具项带 AI badge；团队为诚实占位、我的显示当前稿信息并可「保存当前页为模板」（复用既有 `POST /api/templates`）；client 补 `createTemplate`、模板类型带上 `pages`；图标改 mask-image 着色并书面 justification。
- [x] **99 模板分层展示与拖入组合**：模板卡选中后展开其独立图层行（图片/文字），每行 HTML5 draggable 且可点击添加；`TrueLayerCanvas` 宿主新增 `onDragOver/onDrop`，按 zoom 与 `getBoundingClientRect` 换算页面坐标，回调 `api.addLayer` 生成新独立图层（不替换整页），落点钳制在页面内；保留「套用整个模板」原行为与 `tl-tpl-${id}` testid。
- [x] **100 验证与评审闭环**：TDD 红灯先行（8 条失败→全绿）+ 4 条边界回归；前端 21 files/175 passed、后端 308 passed/1 skipped、lint/build 绿；真机 1440/768/375 三断点真实 drop 事件 3/3 pass（nav 64/56/56px、选中色 rgb(22,100,255)、console 0），证据 `docs/evidence/template-composition*`；judge 两轮（首轮 4 blocker→复审 **APPROVED 0 blocker**）、security 两轮（A04 无限加层 serious→后端 100 层硬上限+z 钳制→APPROVED 0 serious）；白名单外后端补丁 2 文件已补记。

## 待做队列（2026-12-09，用户截图反馈：图层叠加）
> 用户引用羚珑编辑页：图层应真实在同一页面层层叠加（多张图同时可见），而不是点击一个图层就把画布切成那一张结果图。当前 `/editor` 的 `onLayerPick` → `onHistoryPick` 只替换 `afterUrl`，画布永远单图；`/design` 已是真叠加无需改。

- [x] **93 spec 工件**：`docs/specs/editor-layer-stack/{spec,contract,features}.md|json` 落盘；C1–C5 / @s1..@s4。
- [x] **94 Konva 画布多层叠加**：`KonvaDocumentCanvas` 加 `stack`+`StackLayerView`（按层加载 URL、visible/opacity 独立、未传 stack 兼容单图）；`BeforeAfterSlider` 从 layers+layerUrls 构造 stack 并 `.reverse()`（最新结果绘制在最上），输出 `data-stack-order`；`EditorPage` 用 `layerKey` 去重拉取 blob URL、新批次提交后 rAF 释放旧批、失效 in-flight 立即 revoke（judge 三轮 blob 泄漏 blocker 全修）；新增独立 `selectedLayerId`，点击图层只选中不切 afterUrl，`resultId` 仍供工具结果/导出/历史切图。
- [x] **95 测试与真机**：TDD 4 条（Konva 2 + 叠加顺序 1 + 点击不切换 1），红灯→全绿；真机跑 2 工具后 51 层按 z 叠加、点击图层 afterSrc 恒定，1440/768/375 全 pass（无溢出、console 0），证据 `docs/evidence/editor-layer-stack*`。
- [x] **96 验证与评审闭环**：前端 21 files/163 passed + lint/build 绿；judge 三轮（B1 blob 泄漏×2 + B2 三断点证据 → 逐修 → 终审 **APPROVED 0 blocker**，裁决 `docs/specs/editor-layer-stack/progress/editor-layer-stack*.judge.md`）。

## 待做队列（2026-12-09，用户截图反馈）
> 来源：用户两张截图 + 羚珑 `https://ling.jd.com/v4/design?template=2128677939535941634&type=edit` 参考。① `/editor` 空状态（无图）右侧仍列历史残留图层，图层行蓝色滑块（透明度）无可见说明；② `/design` 已明确要求 AI 助手移到右侧、左侧收成一排图标按钮，按羚珑范式。模式 A，白名单见 spec。

- [x] **89 spec 工件**：`docs/specs/editor-right-ai-layout/{spec,contract,features}.md|json` 落盘；C1–C5 + @s1..@s5；白名单 12 文件。
- [x] **90 /editor 空状态图层修复 + 滑块标签**：`LayerPanel` 加 `hasImage`（EditorPage 传 `Boolean(activeId && images.length)`）；无图时 `lp-empty` 空态、零图层行；透明度行加可见「透明度 n%」标签，可见/锁/上移补中文 tooltip；TDD 3 条（含 App 首屏用例按契约迁移）。
- [x] **91 /design 布局重排**：右栏新增 `AI 助手/页面/图层` tab（默认 AI），AI 内容迁入右栏且 `tl-ai-prompt/tl-ai-run` data-testid 不变；左栏移除 AI 入口、收成 4 枚本地 SVG 图标按钮（模板/素材/文字/抠图）；≤820px 右栏改为「面板」按钮控制的抽屉，≤480px 顶栏换行防溢出。
- [x] **92 验证与评审闭环**：前端 20 files/159 passed、lint/build 绿；真机 1440/768/375 × 2 页六组全 pass（console 0、无横向溢出、图标全加载），证据 `docs/evidence/editor-right-ai-*`；judge APPROVED 0 blocker（`docs/specs/editor-right-ai-layout/progress/editor-right-ai-layout.judge.md`）；`visual_check.mjs` 图层行门槛兼容空态。
- [x] **87 连续拖拽笔刷**：`TrueLayerCanvas` Stage 补 `mousemove` 轨迹采样（半径间距节流、200 笔上限对齐后端 max_length、清空重置、mouseup/leave 停采）；TDD 3 条新测试 + 真机 CDP 拖拽（19 笔连续轨迹 → matting 200 → 三层写入，console 0）。证据 `docs/evidence/brush-drag-check.{json,png}`。
- [x] **88 生产 owner 严格模式 + 历史归属回填**：config `_prod_guard` 强制 `owner_strict=true` + `owner_allowed` 按 `app_env` 双保险；`routes_tools._check_bg_asset` 消除 owner=None 绕过；`backfill_legacy_owners()` 从 5 类权威表一次性幂等回填（完成标记 + 批量单事务 + yield_per + 多 worker 内存重灌）；8 条专项测试（归档/快照覆盖、幂等不覆盖、4 线程并发、完成标记真 bite）。裁决 `docs/specs/security-followup/progress/tasks-87-88*.judge.md`。

## 已完成（2026-12-09 笔画智能抠图接入真图层，模式 A，已提交 c765d76，未 push）
> 用户连续反馈：图层语义（换图图层是否保留）、上传一张图怎么拆层、能否用笔画像 Photoshop 那样抠图；确认「进行处理」。采纳方案：GrabCut 原生 `GC_INIT_WITH_MASK` 支持笔画种子（`GC_FGD/GC_BGD`），无需新模型；自动分割打底 + 前景/背景笔画修正 → 软边 mask → 主体 RGBA + 背景层写回当前页面；同时修掉换图重置图层的问题（换图只替换 base 层 src）。场景 @sc1..@sc5。

- [x] **83 设计工件**：`docs/specs/scribble-matting/{spec,contract,features}.md|json`；定义笔画种子语义、软边/边缘精修、图层写回、换图保留策略；本任务不动代码。
- [x] **84 后端笔画分割 + 拆层端点**：`segment.py:scribble_mask` 用 GrabCut `GC_INIT_WITH_MASK` 把笔画展开为 FGD/BGD 硬种子；`POST /api/layers/matting` 写回 subject/background 两独立层、base 隐藏；配额/revision 前置于重计算，失败退款+删孤儿；页面系→原图系→2048 降采样坐标映射；composite 裸 id 候选兼容；14 条 pytest 覆盖 @sc1..@sc3 + A01/A04 边界。
- [x] **85 前端画笔交互 + 图层接线**：`TrueLayerCanvas` 前景/背景笔刷（Stage 点击收集 strokes、圆点可视化、笔画模式禁选中/拖动）；左栏第五入口「抠图」+ 笔刷切换/半径/清空/开始；`api.matting` 接线；换图保留既有图层只改底图 src；vitest 覆盖 @sc4..@sc5。
- [x] **86 验证与评审闭环**：后端 **298 passed/1 skipped**、前端 **20 files/152 passed** + lint/build 绿；真机用户图前景 4 笔+背景 2 笔→三层「主体·智能抠图/背景·原图/背景」，console 0 error，换图后三层保留，截图 `docs/evidence/scribble-matting-browser.png`；judge 三轮（首轮 2 blocker→二轮 1→第三轮 **APPROVED 0 blocker**）+ security 两轮（Serious 修复后 APPROVED 安全维度）；报告 `docs/specs/scribble-matting/progress/`；HANDOFF 更新 + 本地提交（不 push）。

## 已完成（2026-12-09 真图层架构重做，模式 A，全量重做，未 push）
> 用户真机验证后指出：当前「图层」是把每次操作的结果图堆叠（实测点 5 次按钮累积 25 个 `flip_horizontal` 层），不是真正图层；上轮「模板跑三个工具=三图层」也是错的。用户确认：全量重做（后端扩 LayerDocument + Konva 多独立元素 + 模板预置层组 + 多图层合成导出）；AI 助手移到左侧栏、右侧图层+页面、历史收进页面面板折叠区、尽量中文。用户明确要求「你亲自测试点击按钮，而不是截图」。

- [x] **77 设计工件**：`docs/specs/true-layers/{spec,contract,features}.md|json`；定义真图层模型、页面/模板/素材关系、历史定位、迁移策略；本任务不动代码。
- [x] **78 后端真图层数据结构**：`LayerIn` 扩 type/src/x/y/width/height/rotation/opacity/visible/locked/z/blend；LayerDocument 支持页！新增模板层组 CRUD/套用、多图层合成导出；owner 隔离 + revision 并发保护保留；pytest 覆盖。
- [x] **79 Konva 多独立元素画布**：Stage 下 N 个独立图层元素（图片/文字），选中、拖动、缩放、旋转、层级顺序、可见/锁定/透明度；导出走后端合成；vitest + 真机点击验证。
- [x] **80 素材/模板真语义**：素材=最小单图层，点击加一个图层元素；模板=预置层组 JSON，套用一次生成 N 个独立层；右侧面板真实反映。
- [x] **81 布局与中文**：左侧加「AI 助手」栏（模板/文字/素材/团队/我的 式导航）；右侧改「图层」+「页面」两个面板；历史收进页面面板折叠高级区；英文标签中文化。
- [x] **82 验证与评审**：全量 pytest **284 passed/1 skipped** + 前端 vitest **20 files/149 passed** + lint/build 绿；真机用 `E:\selfMedia\图片\33760392_142951974104_2.jpg` 亲自点击验证（上传→文字 1→2→模板套用 3 层→素材加入 4 层→合成导出成功，console 0 error，1 Konva warning），截图 `docs/evidence/true-layers-design-browser.png`；judge 五轮（首轮 10 → 二轮 6 → 三轮 1 → 四轮 1 → 第五轮 **APPROVED 0 blocker**）+ security 复检 APPROVED 附条件；B10 六合一 micro-PR 已知偏差；裁决 `docs/specs/true-layers/progress/true-layers.judge.md`。

## 已完成（2026-12-09 编辑器修复与布局重构，模式 A，未 push）
> 来源：用户实机反馈 `/editor` 中「裁剪 / 水平翻转 / 垂直翻转 / 旋转 90° / 放大 2x」全部失败；要求操作浏览器看本地布局是否符合「非 AI 工具在画布上方、右侧 AI 直接操作画布 + 素材/模板面板」的企业级范式，并调研羚珑 `https://ling.jd.com/v4/design?template=...&type=edit` 的图层/页面概念（模板=多图层叠加，素材=最小图层）。

- [x] **72 浏览器调研**：用 agent-browser 打开本地 `/editor` 截图 + DOM 审查；打开羚珑编辑页，记录工具位置、右侧 AI 面板、素材/模板面板、图层与页面概念；产出 `docs/specs/editor-layout-redesign/research.md`。
- [x] **73 修复失败工具**：定位裁剪/水平翻转/垂直翻转/旋转 90°/放大 2x 的失败根因，先加回归测试再修，永久保留。
- [x] **74 非 AI 工具上移**：把裁剪/翻转/旋转/缩放/对齐等非 AI 操作从左侧工具 rail 移到画布上方工具条，保持现有 `data-testid` 与后端契约。
- [x] **75 右侧 AI 面板 + 素材/模板**：右侧增加 AI 直接操作画布的对话面板（类似羚珑「新对话」），以及可选素材/模板的面板（类似羚珑「模板/素材」抽屉），按图层概念组织：模板=多图层、素材=最小图层。
- [x] **76 验证与评审**：前端 vitest **18 files/139 passed**、lint/build 绿、后端 pytest **267 passed/1 skipped**、脚本单测 6/6；真机三断点带 token + 上传全 PASS errors=0；judge 三轮复审（首轮 4 blocker → 次轮 3 blocker → 最终 **APPROVED 0 blocker**）；裁决 `docs/specs/editor-layout-redesign/progress/editor-layout.judge.md`；`HANDOFF.md` 更新 + 本地提交（不 push）。：TDD、全量测试/lint/build、真机三断点截图与参照并排目视、judge 模式 A 评审、`HANDOFF.md`/`TASKS.md` 更新、本地提交（不 push）。

## 已完成（2026-12-09 首页视觉升级：符合企业级审美，模式 A，未 push）
> 来源：用户要求操作浏览器审查首页后裁决——信息架构符合企业级标准，视觉只算及格（工具卡单薄、Hero 空旷、素材尾行空 3 格、侧栏无图标、字号层级弱、品牌标识弱/文案偏 C 端）。用户确认「都做，先写 tasks 文档」。参照物：羚珑工具卡与侧栏的视觉语言 + RetouchBench 自有蓝白灰品牌（不照搬其图片/数据）。场景 @v1..@v7。

- [x] **65 设计工件与参照对齐**：`docs/specs/home-visual-upgrade/{spec.md,contract.md,features.json}` 落盘；明确每项改进的验收标准、断点要求、回归锁位置；本任务不动代码。
- [x] **66 工具卡升级（@v1）**：6 张卡图标放大 + 每项一个低饱和主题色底 + 中文副标题 + hover 抬升/阴影；href 与 6 个真实 tool id 不变；SVG 仍本地无脚本。`HomePage.test.tsx` 断言图标/副标题/主题色 class 存在。
- [x] **67 Hero 视觉锚点（@v2）**：首屏加入示例图/拖拽提示区，消除 1440 下左标题右按钮的大片留白；上传入口可用；375/768 保持紧凑不溢出。
- [x] **68 素材网格 4 列（@v3）**：桌面 5→4 列（12 张 = 4+4+4 尾行填满），响应式 4/3/2/1；沿用 516px webp 缩略图；`visual_check.mjs` 加首行 4 张断言防回退。
- [x] **69 侧栏图标与字号层级（@v4/@v5）**：侧栏 5 项加本地 SVG 图标（16–18px、选中蓝）；h1 28–32px / h2 20px / 正文 14px / 辅助 12px，对比度达标；搜索占位符与文案去 C 端词（「灵感」→「模板」）。
- [x] **70 品牌标识（@v6）**：顶栏 logo 从 RB 方块升级为自有 SVG 标识（呼应 AI 修图），与文字锁定；顶栏高度与布局不变。
- [x] **71 验证与评审闭环（@v7）**：TDD 全程；前端 vitest **17 files/132 passed** + lint/build 绿 + 后端 pytest **267 passed/1 skipped** + 脚本单测 6/6；真机 1440/768/375 全 PASS（firstRow 4/2/1、选中图标 `rgb(22,100,255)`、errors=0）+ 三断点截图目视核对；judge 首轮 BLOCKED 2 项（`<img>+currentColor` 选中图标不变蓝、断点与契约不符）→ 修（mask-image 着色、1439/1023/767 断点）→ 复审 APPROVED（0 blocker）；`HANDOFF.md` 更新 + 本地提交（不 push）。

## 已完成（2026-12-08 素材中心与工具入口 library-and-tools，模式 A，未 push）
- [x] **60 spec 工件**：`docs/specs/library-and-tools/{spec,contract,features}.md|json` 落盘并批准；C1~C6 + @s1..@s8；用户确认 5 点（收藏独立/使用过素材进我的空间/恢复原位/真删/SVG 图标）。
- [x] **61 后端**：3 表（user_asset/favorite/recycle_bin）、9 端点（我的空间/收藏夹/回收站）全 owner 隔离；软删+恢复原位+永久删除；`store.delete_object` 统一入口（owner 校验 + key 映射 + 状态清理）；12 条契约测试。
- [x] **62 前端**：首页导航改 5 项（删「修图工作台」）+ 6 张本地 SVG 工具卡直达真实工具；`LibraryPage` 三 Tab；@s7 三处自动登记（模板点击/上传/工具结果，失败静默）；窄屏导航空白视觉修正 + 高度回归锁。
- [x] **63 评审闭环**：judge 首轮 BLOCKED（B1 越权删 MinIO PoC 已验证、B2 result 未真删）→ 修（双层 owner 校验 + source→key 映射 + template 不可删 + favorite 残留清理）→ security 复审 APPROVED（PoC 重放 400/403/403，0 serious/0 moderate）→ judge 最终 APPROVED（0 blocker，5 nit 修 4）。
- [x] **64 验证闭环**：后端 pytest **267 passed/1 skipped**（library 专项 12）；前端 vitest **17 files/126 passed**；lint/build 绿；脚本单测 6/6；真机首页 + `/library/{assets,favorites,recycle}`×{375,768,1440} 共 10 组全 PASS（errors=0、窄屏 navH=53）；截图 `docs/evidence/library-{assets,favorites,recycle}-{1440,768,375}.png` + `library-tools-home.png`。

## 已完成（2026-12-08 素材后台 CMS Admin，模式 A，未 push）
- [x] **55 spec 工件**：`docs/specs/cms-admin/{spec,contract,features}.md|json` 落盘，用户批准（diff 审计/软删/回落/MinIO）。
- [x] **56 后端**：3 表（campaigns/materials/admin_audit）、公开读（按时间/发布态过滤）、管理 CRUD、字段级 diff 审计、软删、MinIO 上传/代理读；`/api/auth/me`；10 条测试。
- [x] **57 前端**：`/admin` 三 Tab 管理页（活动/素材/审计）、服务端权限守卫、管理员入口、首页接口驱动 + 回落；4 条测试。
- [x] **58 评审**：judge 首轮 BLOCKED（上传缺审计/diff 格式/空断言/@s8 缺证据）→ 全修 → 最终 APPROVED；security-reviewer 首轮 Serious SVG XSS + Moderate 归档仍公开读 → 全修 → APPROVED。裁决落盘 `docs/specs/cms-admin/progress/`。
- [x] **59 验证闭环**：后端 pytest **255 passed/1 skipped**、前端 vitest **119 passed**（Node 22.22.2）、lint/build 绿、脚本单测 6/6；真机首页 PASS（回落路径 errors=0）、管理页 375/768/1440 三断点 PASS；截图 `docs/evidence/cms-{admin,admin-375,admin-768,admin-1440,home-fallback}.png`。后端已重启加载 CMS 路由（PID 7556）。

## 已完成（2026-12-08 效果图网格改回一行 6 张，未 push）
- [x] **54 网格 6 列**：用户反馈「图太大，缩小为羚珑那样的一行六张」；`.hp-template-grid` 4→6 列（gap 18→14），卡片 meta 收紧；响应式 6/5/4/2/1。`visual_check.mjs` 加 `firstRowCards`/`cardWidth` 采集，桌面视口断言首行 6 张。真机 1440 PASS（firstRow=6、cardWidth=183、12 图加载、errors=0），截图 `docs/evidence/grid-six-home.png`。前端 114 passed、lint 绿、脚本单测 6/6。

## 已完成（2026-12-08 图片加载优化：对标羚珑 CDN 缩略图，未 push）
- [x] **51 生成 516px webp 缩略图**：12 张商品图（16.7MB）→ 516px webp（421KB，40×）；`frontend/public/templates-real/thumbs/*.webp`。
- [x] **52 首页加载缩略图**：`HomeTemplate` 加 `thumb` 字段；首页卡片用 webp 缩略图，工作台模板参考层仍用大图 png（点击后才加载）；nginx 静态素材 30 天 immutable 缓存。TDD +2 条。
- [x] **53 验证闭环**：前端 114 passed、lint/build 绿；后端 245 passed/1 skipped；脚本单测 6/6；真机首页 PASS（12 缩略图全加载）、工作台模板门 PASS（参考层大图）；截图 `docs/evidence/thumbs-{home,editor}.png`。

## 已完成（2026-12-08 首页企业级重构，用户确认执行，未 push）
- [x] **46 首页重构**：删修图 Hero/常用工具九宫格；左侧导航砍到 4 个真入口（素材首页/修图工作台/我的素材/最近使用）；营销日历从首屏移除（数据保留在 home.ts）；素材卡加大 + hover「用这个修图」；赞助位从主区移到页脚。TDD 9 条。
- [x] **47 工作台模板承接**：素材卡进 `/editor?template=<id>&prompt=<encoded>`；画布右下角显示模板参考图层（可关闭），prompt 预填，工具预选换背景；保留文生图入口（A 方案）。
- [x] **48 创作页与落地页收口**：`/create`「生成」按钮改为真跳 `/editor?tool=text_to_image` 并带 prompt；`/landing` 重定向到 `/`，退役旧「一句话生成」。
- [x] **49 真实图替换**：12 张 SVG 效果图全部替换为 AI 生成的真实商品场景图（`frontend/public/templates-real/*.png`），PIL 裁掉底部水印带，按模板 id 重命名；无降级（生成能力可用）。
- [x] **50 验证与闭环**：HomePage 9/9、App 19/19、Pages 9/9、前端全量 112 passed、lint/build 绿、后端 pytest 245 passed/1 skipped、脚本单测 6/6；真机首页 PASS（4 导航/上传区/0 工具组/12 真实图全加载/赞助在页脚）、工作台模板门 PASS（参考层存在）；截图 `docs/evidence/enterprise-{home,editor-template}.png`。

## 已完成（2026-12-08 免费 BYOK + 修图优先，未 push）
- [x] **42 首页修图优先与工具直达**：首屏增加上传/开始修图主按钮；工具卡直达 `/editor?tool=...`；模板卡带 prompt 进入工作台并自动预选工具。回归锁首页/创作页/工作台（commit `d8e529a`）。
- [x] **43 前端 BYOK 配置与去收费展示**：新增模型 Key 设置（sessionStorage 不持久化）、统一请求头注入、移除套餐/剩余展示；静态赞助位（commit `d9a9169`）。本轮收尾把 BYOK Key 发送端点收窄到真正调用模型的 `/tools/{name}/run`、`/batches`、`/edit/*`、`/agent/*`（工具清单/额度等不带 Key），补 SSE 携带 Key 与不进 URL 断言。
- [x] **44 后端请求级 Key（BYOK）**：Header 读取 provider/key，请求级 ContextVar 注入 Provider；不进 params/日志/历史/SSE；Provider 支持实例 key（commit `0e36c19`）。本轮收尾：CORS header/method 显式白名单、生产禁止通配 Origin、厂商异常回显文本 Key 脱敏。
- [x] **45 验证与文档闭环**：后端 pytest **245 passed / 1 skipped**、前端 vitest **112 passed**、tsc/lint/build 绿、真机脚本单测 6/6、首页/工作台真机双门 PASS（paidText=false、console 0）。安全评审 APPROVED（0 critical/serious/moderate，low/nit 本轮已全部处置）。

## 待做（2026-12-04 用户截图反馈）
- [x] **41 首页重构成企业工作台式模板首页**：参考羚珑首页，但只借鉴布局，不爬取其图片/数据。`/` 改为首页（左侧导航、顶部搜索/账号、营销日历 4 卡、3 组工具、12 张自有 SVG 效果图、分类/搜索筛选、卡片跳 `/create`）；原工作台迁到 `/editor`。TDD 11 条新增用例；1440/768/375 真机无溢出、console 0。图像生成权限确认超时，改用本地自绘 SVG 素材，不复制外部版权图。
- [x] **40 工作台顶栏显示登录信息**：用户截图反馈 "/ 直接进工作台且看不到登录入口/当前账号"。根因：首屏静默 demo 自动登录、顶栏只有套餐/额度，没有任何账号或登录入口；`/auth` 仅能从 `/landing` 到达。修法：顶栏显示当前账号（从 JWT sub 读取，仅展示）+「登录 / 切换账号」链接 +「退出」清 token 跳 `/auth`；回归锁 + 真机三断点验证。

## 待做（2026-12-04 全量缺口盘点：未完成项统一登记）
> 来源：HANDOFF.md 各轮「未做 / 仍未做」条目 + 参考项目 ai-picture-editor 22 工具对比 + 用户历史反馈。按 P0（架构/核心能力）→ P1（体验深化）→ P2（产品化/质量）排序。完成一项勾选一项，并在 HANDOFF.md 顶部追加完成记录。

### P0 架构与核心画布能力
- [x] **29 真正 react-konva 文档画布**：当前画布仍是 `img + CSS transform`（`BeforeAfterSlider.tsx`），`konva`/`react-konva` 虽在 `frontend/package.json` 但未真正接入。参考项目 `ai-picture-editor` 的权威数据是后端 `LayerDocument`，前端只做交互预览、变换写回（`backend/app/layers.py`、`edits/document.py`）。需把选区/变换/笔刷从 DOM 事件迁到 Konva Stage/Layer/Shape，保持现有 `data-testid` 与后端图层文档一致。约束：先加回归测试锁住现有行为，再分阶段替换，避免一次性重构引入回归。
- [x] **30 扩图（outpaint）走 provider 真模型**：参考项目 `providers/dashscope.py` 的真扩图能力。当前我们**没有** outpaint 工具（`expand` 仅是 mask 膨胀参数，`builtin.py:73-75`）。需新增 `outpaint` 工具（参数：方向/扩展比例/prompt），接 provider 真模型重绘扩展区域；TDD 覆盖参数校验与本地兜底；真机验证扩展区域与主体边缘融合。
- [x] **31 超分走 provider 真模型**：当前 `upscale` 是 Lanczos + UnsharpMask 本地近似（`builtin.py:_upscale`），不是参考项目 `providers/dashscope.py` 的真超分。需接真模型 provider，保留本地放大作为 `queued=False` 快速档，真模型作 premium 档；TDD + 真机对比清晰度。
- [x] **32 拆层（layer_split）**：参考项目 = rembg + OpenCV inpaint + OCR + provider 重建背景。当前**无**此工具。需输出主体层/背景层两张图，落后端 `LayerDocument`；TDD 覆盖层分离与文档写入；真机验证图层面板可见两层。
- [x] **33 笔刷（brush）独立工具**：当前笔刷仅是 `strokes` 参数（选区输入），不是独立工具。参考项目笔刷 = PIL 光栅化（`edits/mask.py:31`）。需新增 `brush` 工具（参数：strokes/颜色/半径/擦除模式），支持前景补充与背景擦除；TDD 覆盖笔画光栅化；真机在画布上涂抹出图。

### P1 体验深化（对标羚珑/参考项目视觉）
- [x] **34 左侧模板库缩略图瀑布流**：参考项目与京东羚珑均有模板/素材瀑布流入口，当前左侧只有工具控制台与紧凑工具卡。需在工具 rail 加模板库 tab，支持缩略图瀑布流 + 点击套用模板 prompt。
- [x] **35 画布右下角浮动缩放条**：当前画布缩放依赖固定 CSS 尺寸，无浮动缩放控件。参考项目有右下角浮动 zoom bar（缩放/适应/百分比回显）。需加浮动控件并接 Konva Stage scale（依赖任务 29）。
- [x] **36 右侧图层缩略图**：当前 LayerPanel 只显语义名 + 层级序号 + 滑块，无缩略图。需在每行加结果图缩略图（走 `/api/results/{id}` 带 JWT），保持紧凑密度；TDD + 真机 1440/768/375 无溢出。

### P2 产品化与质量
- [x] **37 注册端点 + 多用户账号体系**：当前后端仅 `demo/demo1234` 硬编码账号、**无 register 端点**；`AuthPage` 按 YAGNI 只做登录。企业级需补注册/邮箱验证/密码重置，且数据隔离按 user 维度（当前 `owner=user` 已预留）。注意安全铁律：不得硬编码凭证，JWT 鉴权全覆盖。
- [x] **38 u2net 分割精度（第二只袋鼠被当背景）**：素材模式去光晕后剩余边界——u2net 对画面右侧第二只袋鼠分割不准，被当作背景换色（见任务 22）。已提供 P0-3 点选补主体作为交互修正路径，但自动分割模型仍未替换。需评估换 IS-Net/BiRefNet（权重 179MB 下载慢，上次放弃）或加多实例后处理。
- [x] **39 真机验证机制常态化**：按记忆规则，每次功能/UI 改动完成前必须做真浏览器视觉验证（不能只凭 tsc/vite build 通过就声称完成），含真实渲染尺寸 `getBoundingClientRect`、关键资源 HTTP 状态、渲染数量、console 错误=0；UI 改动还需与参照物截图并排目视核对。当前为人工执行，需固化进脚本/CI 减少漏检。

## 已完成（2026-12-04 续：依赖升级 + 新增旋转/放大画布工具）
- [x] **28 新增 rotate_90 / upscale 画布工具（TDD + 真机）**：对标参考项目的旋转/超分能力，后端 `builtin.py` 新增两个纯本地工具——`rotate_90`（direction=cw/ccw，PIL transpose）、`upscale`（scale 1~4 + UnsharpMask 锐化）。TDD 先红后绿：`test_canvas_tools.py` 加 6 条（旋转两向、放大、noop、上限钳制、sharpen）；真机暴露 sharpen=True 走 `Image.Filter` 错误引用导致 502，补回归后修为 `ImageFilter.UnsharpMask`。前端 `EditorPage.tsx` canvas-actions 加「旋转 90°」「放大 2x」快捷按钮，工具清单 11→13。真机：上传图→旋转（额度 88→87、结果图正常）→放大 2x（87→84、200、图层链 upscale/rotate_90/flip 可见、console 干净），证据 `docs/evidence/canvas-tools-0{2,3}-*.png`。pytest 209 passed/1 skipped、vitest 68 passed、lint/build 绿。
- [x] **27 前端 dev 依赖升级消除 8 个 npm audit 漏洞**：`npm audit`（官方 registry）报 8 漏洞（2 critical/4 high/2 moderate）：vitest/tinypool/@vitest/mocker（critical/moderate）、vite、react-router、source-map-js、ws。先 `npm update` 在 `^` 范围降到 3（剩 vitest 系）；vitest 5.1.2 需 Node 22.12+，改用支持 Node 20 的修复版 4.1.12，vite 对齐 8.2.6，router 7.18.7。途中踩 npm `edgesOut` peer bug + rolldown native binding 目录被 cleanup 改名（手动重命名修复），最终用本地已有 Node 22.22.2 重建依赖树，`found 0 vulnerabilities`。vitest 4.1.12 / vite 8.2.6 / tsc / build 全绿（68 passed）。**环境注意**：系统 Node 20.16 不满足 vite 8 官方要求（仅警告）；用 Node 22.22.2（`C:\Users\lqq\.workbuddy\binaries\node\versions\22.22.2`）跑前端工具链可避免 EBADENGINE 与 rolldown sourcemap bug。

## 已完成（2026-12-03 用户截图反馈：上传后没有大图 / 逐功能真机走通）
- [x] **17 修复画布仅结果才显示、逐功能实机验证**：`BeforeAfterSlider` 的 `!beforeUrl || !afterUrl` 在已上传但无结果时把原图一起藏掉（用户截图：1 张图片+缩略图有图，中间却是空状态）；文生图无原图场景同理。先加 4 条回归测试（上传后原图可见、仅结果可见、空状态仍引导、双图保留滑杆），修复前 2 failed → 修复后全绿；真机把 8 工具 / 上传 / SSE / 对比滑杆 / 批量 ZIP / 素材 / 历史 / 图层 / 撤销重做逐个走通，1440/768/375 实测无溢出、console/errors 0，证据 `docs/evidence/detail-01..12-*.png`。pytest 179 passed / 1 skipped，vitest 51 passed，lint/build 绿；分支未 push、provider 仍 mock。

## 进行中（2026-12-04 多页面产品化：主页/登录/创作/编辑工作台）
- [x] **26 补齐产品页面结构 + 画布工具**：用户对比参考项目截图指出"我们只有一个功能页面，人家有主页、登录、创作、创作工作台"。参考项目用 `react-router-dom` + `pages/{Landing,Auth,Create,Editor}Page.tsx` + `layouts/stores`。迁移方案：① 安装 react-router-dom；② 把当前 App.tsx 工作台抽成 `pages/EditorPage.tsx`（保所有 data-testid 与逻辑）；③ 新增 `LandingPage`（营销首屏，参考用户截图的"一句话，交付可上架的商品物料"）、`AuthPage`（登录/注册，复用现有 api.login/register）、`CreatePage`（prompt + 比例 + 上传，进入 editor）；④ `App.tsx` 改路由壳；⑤ 编辑器接入 react-konva 画布 + 裁剪/水平翻转/垂直翻转工具栏（后端 document 变换）。TDD：页面渲染/路由跳转/工具调用测试；真机逐页面截图；pytest+vitest+lint/build 全绿。

## 进行中（2026-12-04 调研并启动 ai-picture-editor 参考项目）
- [x] **25 参考项目画布能力调研 + 启动**：用户问 ai-picture-editor 的画布能力（裁剪/翻转/去背景/换背景/扩图/超分/调色/拆层/点选/笔刷）哪里来的、资源够不够启动。code-explorer 探索结论：框架是 **react-konva + konva 10.3.1/19.2.5**，权威数据是后端 `LayerDocument`（`backend/app/layers.py`），前端只交互预览；逐项能力：裁剪/翻转=纯文档变换（`edits/document.py:11,145`），去背景=rembg/ONNX（`edits/pixels.py:9`），换背景/扩图/超分=外部 DashScope API（`providers/dashscope.py`），调色=PIL+Konva 滤镜，拆层=rembg+OpenCV inpaint+OCR+provider，点选=SAM via rembg，笔刷=PIL 光栅化；工具注册 `tools/__init__.py:23-46` 共 22 个；入口 `EditorToolbar.tsx:147-245`。
  - 资源检查：内存/CPU/磁盘充足；frontend/node_modules + backend/.venv 都在，venv Python 3.13.5 + fastapi/rembg/cv2/arq 全装；docker compose 起 postgres/redis/minio（7311/7312/7313，全 healthy）；后端 7302 `/api/health` = `{"api":"ok","database":"ok","storage":"ok"}`；前端 7301 200。
  - 真机走通：首页→注册 demolook→创作页上传图→自动进编辑器（`/editor/{sessionId}`），实际看到全套工具栏：裁剪/水平翻转/垂直翻转/去背景/换背景/扩图/超分/调色/拆层/点选/笔刷/撤销/重做/对比/缩放/适应/导出/图层；canvas=2。证据 `docs/evidence/ref-app-0{1,2,3}-*.png`。console 干净。
  - 服务保留运行：ref 项目 7301/7302 + 3 容器；本工作台 5173/8000。

## 进行中（2026-12-04 专业工作台 UI 重构（去玩具感））
- [x] **24 UI 重构对标京东羚珑**：用户对比截图后指出"像没有审美的玩具"，给出 `https://ling.jd.com` 与参考图。web_fetch 抓取页面结构，确认诊断：羚珑=全局顶栏+大留白画布+密集整齐面板+白灰基底+蓝色仅主操作；我们=渐变/大圆角/彩色阴影/紫色 pill 满屏、画布被下方 268px 面板挤压。改造：① 新增 `.app-topbar` 全局顶栏（上传/批量/导出/额度统一入口），去掉 workspace 内重复工具栏；② 配色改白灰基底 + `#1664ff` 主操作色，去 body 渐变、卡片阴影、紫色 pill；③ 画布区从 570px 增高到 811px（下方批量/素材改为按需展开，默认 1px）；④ 工具卡/按钮去大圆角与悬浮阴影；⑤ 右侧图层行改语义名（换背景/抠图…）+ 层级序号 + 紧凑列表滑块，替代清一色 `background_replace` 重复文字。真机截图 `docs/evidence/pro-ui-01-empty.png`、`pro-ui-02-final.png`；vitest 63 passed、lint/build 绿、console 干净。测试随 UI 从"工作台下方 tablist"改"工作区面板"、按钮定位从 workspace-toolbar 改 app-topbar（按钮语义与功能未变）。

## 进行中（2026-12-04 P0 企业级基础能力：纯色/变换/点选/边缘精修）
- [x] **23 P0 四项企业级基础能力（spec 驱动 + TDD）**：用户要"对标企业级，从 P0 开始"，先 web_search 给出参考地址（Adobe Firefly / remove.bg / Photoroom / 阿里鹿班 / 京东羚珑；开源 rembg / SAM）。spec 落盘 `docs/specs/{solid-background,subject-transform,multi-subject-points}/`（含 contract + features.json）。
  - **P0-1 纯色背景**：`solid_color` HEX 参数（#RGB/#RRGGBB），solid 优先于素材/prompt，alpha 合成；前端 ParamField 新增 color 控件（取色器+HEX 框），主参数区。TDD 5 条契约（含路由层 400 修复：真机曾暴露"必须提供 prompt"漏算 solid_color）。真机红底出图成功，证据 `docs/evidence/solid-bg-red.png`。
  - **P0-2 主体变换**：CSS transform 包裹结果层 + 9 个手柄（←→↑↓/−/＋/↺/↻/重置）+ 数值回显；localStorage 持久化；导出端点加 x/y/scale/rotation 参数，PIL 仿射烘焙保证下载与画布一致。TDD 4 条测试，真机手柄操作 + 导出像素差异验证通过，证据 `transform-applied.png`。
  - **P0-3 点选补主体**：因 BiRefNet/IS-Net 权重需下载 179MB（网络过慢）调整为用现有 SAM 点选；画布左键前景点/右键背景点 + 标记 + 清空，points 注入执行参数。TDD 3 条测试，真机点选标记与计数通过，证据 `point-mode-add.png`。
  - **P0-4 边缘精修**：mask 模块加 `erode`（MinFilter 收缩背景选区保护主体边缘），`_build_mask` 链 expand→erode→feather，工具参数加 expand/erode。TDD 4 条测试，真机确认高级区三参数可见。
  - 全量：pytest **199 passed / 1 skipped**、vitest **63 passed**、lint/build 绿、console 干净。分支未 push，provider 真实 DashScope 模式。

## 进行中（2026-12-04 用户截图：素材换背景袋鼠边缘白紫光晕）
- [x] **22 素材模式去光晕**：用户截图反馈袋鼠换背景后边缘一圈白紫光晕、很违和。定位到最近历史是 `mode: asset`，根因是素材模式走了 `deai()`（Poisson seamlessClone + 边缘光照/颗粒匹配），这套是为 AI 生成渐变背景设计的，真实照片素材会被往原图色拉、在主体边界产生 halo。TDD 加 `tests/test_asset_mode_halo.py` 3 条回归（背景=素材色、主体像素严格保留、边界无光晕），修复前 1 failed（边界像素 156,148,162 灰紫）→ 修复后全绿。修复：素材模式改用 `pixels.composite_over()` alpha 合成，Poisson 只留给模型模式。后端 188 passed/1 skipped，重启真机用宝蓝素材复跑：背景干净蓝色、光晕消失，证据 `docs/evidence/asset-halo-fixed.png`。**剩余边界**：u2net 对画面右侧第二只袋鼠分割不准，被当作背景换成蓝色——属 mask 分割质量问题，非光晕，已如实记录。

## 进行中（2026-12-04 用户反馈：上传素材后左侧下拉不刷新 + 企业级做法调研）
- [x] **21 素材列表跨组件同步**：真机复现——中栏素材库上传 `new-blue-bg.png` 后素材卡变 3 张，但左侧工具控制台 `.tc-asset-select` 仍是旧的 2 张。根因：`AssetLibrary` 上传后只更新自身 state，`ToolConsole` 仅在 mount 拉一次 `listBgAssets`，两者无同步。修复方案：App 持有 `assetVersion`，AssetLibrary 上传/删除后回调递增，ToolConsole 监听版本变化重拉。TDD 加回归（上传后下拉含新素材），真机复测。另：web_search 调研 Adobe Firefly 企业版做法（支持上传图片/纯色/生成式填充替换背景 + Bulk Create 批量），用于回答用户"企业级是否也这么做"。

## 进行中（2026-12-03 用户反馈：看不到背景素材是啥）
- [x] **20 素材可见性改进 + 真机验证素材换背景**：用户问"更换背景素材怎么办、看不到素材是啥"。真机确认素材链接正常（640×640 原图、blob 缩略图），但缩略图仅 66×54、名称截断、工具面板选中后只显示一串 ID。TDD 加"选中即见大图预览"回归（先红后绿）；`ToolConsole` 新增 `.tc-asset-preview`（88×66 预览图 + 文件名 + 尺寸 + "不调模型，直接融合"说明），`AssetLibrary` 缩略图放大到 98×84、文件名两行完整显示，下方面板加高到 268px。真机验证缩略图 98×84、预览大图可见、选素材后执行换背景成功（额度 81→80、无错误）。vitest 54 passed、lint/build 绿，证据 `docs/evidence/asset-check-{before,after}.png`、`asset-preview-selected.png`、`asset-mode-result.png`。

## 进行中（2026-12-03 切真实模型 + 历史 401 根因修复）
- [x] **19 切真实 DashScope 跑通 + 修复历史 401 竞态**：`backend/.env` 改 `FORCE_MOCK=false`、`PREMIUM_PROVIDER=dashscope`（FLUX key 无效），重启后端 `/health` 返回 dashscope、前端「演示模式」标识消失；真机上传图执行白底换背景，DashScope 异步任务约 50s 完成，结果图出现、额度 82→81、console 干净，证据 `docs/evidence/real-dashscope-white-result.png`。真实跑通时暴露反复出现的 `历史加载失败：401`：根因是 HistoryPanel 在 `authReady` 前就挂载，用空 token 请求 `/history`；且 bootstrap 原用不校验 pv 的 `/billing/status` 验活，旧 token 也会混入。修复为 `/usage` 验活 + HistoryPanel 加 `authReady` 守卫，加 2 条回归；真机首屏历史 50 条、错误 null，证据 `docs/evidence/real-boot-no401.png`、`real-token-401-fix.png`。vitest 53 passed、lint/build 绿、pytest 185 passed/1 skipped。

## 进行中（2026-12-03 用户截图反馈：说红色却出蓝色）
- [x] **18 修复演示模式颜色语义与 Poisson 纯色丢色**：`MockProvider.fill/generate` 原按 `md5(prompt)` 前 6 位取色，从不解析"红色"等语义，演示模式直接误导；且 `deai()` 的 `cv2.seamlessClone` 对纯色 patch 会把整块拉回原图色（截图黄白光晕+蓝残块）。先加回归测试（红/蓝/绿/白/黑/黄、英文变体、哈希回退、融合后颜色保留），修复前 4 failed → 修复后 6 passed；实现颜色词优先级匹配 + Poisson 纯色短路（边缘仍羽化）。后端 185 passed / 1 skipped；真机复测"换成红色"出红底、白底场景正确，证据 `docs/evidence/color-fix-{red,white}-result.png`。

## 进行中（七层流水线）
- [x] **08 服务端权威图层文档**：`LayerDocument` + revision + history_seq + 快照撤销重做；`layer_id × mask` 交集与过期 revision 失效；前端 LayerPanel 从服务端读写（先写回归测试）
- [x] **09 AI 局部替换 + 像素评测**：`replace_region`（prompt + mask 换材质/换物体），`app/eval` cases.json + alpha_iou/mae/psnr/size 指标接 CI
- [x] **10 ToolSpec 注册表 + plan→verify**：工具参数一处定义供前端/服务端/LLM 共用；计划校验工具/参数/依赖/环/步数 + 多步确认
- [x] 前端 dev 依赖升级（见任务 27：vitest 4.1.12 / vite 8.2.6 / router 7.18.7，0 漏洞，vitest/build 绿）

## 进行中（2026-12-01 工作台视觉精细化）
- [x] **16 精细化当前三栏布局并补完批量添加图片**：补充设计 token、面板阴影、工具卡/按钮/标签/图层行状态与焦点态；空状态做成引导卡片；隐藏重复素材上传控件；批量「添加图片」上传后自动加入选中集。真机 1440/768/375 点击与截图通过，console/errors 干净，证据 `docs/evidence/polish-*.png`。

## 已完成（2026-12-01 按用户设计稿重做工作台）
- [x] **15 按设计稿实现三栏工作台**：左侧工具控制台（默认选中换背景、高级参数折叠）、中间工具栏/画布/批量与素材标签、右侧图层/历史标签；空状态含上传 CTA 与 3 个可点击示例提示词；上传→执行→对比→导出、加入批量、素材选择、历史切换均真机通过；375/768/1440 无横向溢出、console/errors 干净。证据 `docs/evidence/design-{1440,768,375,result}.png`。

## 待做（2026-12-01 用户截图可用性反馈）
- [x] **14 侧栏滚动后工具不可见 / 首屏不知如何用**：新增顶栏常驻导航（上传/工具/批量/图层/历史）、画布三步引导、mock 演示标识，并补 `/api/health` 供前端读取 provider；真机复现滚动到底后工具不可见，修复后点击“工具/上传”均可带回视野，截图 `docs/evidence/browser-usability-fix.png`。

## 已完成（2026-12-01 失效 token 401 自愈）
- [x] **13 真机复现并修复残留失效 token 导致工具清单 401**：全新 profile 没覆盖旧 token 场景；用 agent-browser 注入 `invalid-token` 后刷新，复现 `工具清单加载失败：401 invalid or missing token`。修复为启动先验活本地 token，401 则清 token 并重登，子面板拿到新凭证；补 `App.test.tsx` / `client.test.ts` 回归。真机复测工具数 8、错误提示消失、token 已刷新，截图 `docs/evidence/browser-token-fix.png`。

## 已完成（2026-12-01 浏览器直接操作复核）
- [x] **12 浏览器直接操作复核功能完整性**：用 agent-browser 驱动真实 Chrome，完成上传→换背景 SSE→撤销/重做→素材缩略图→批量 ZIP，页面控制台干净；发现并修复顶部剩余额度不随执行刷新的缺陷（单图与批量完成后都重新拉 `/usage`），回归 `App.test.tsx` / `BatchConsole.test.tsx`。证据 `docs/evidence/browser-check-final.png`。

## 已完成（2026-12-01 E2E 实机逐步验证）
- [x] **11 真机 E2E 14 步全通 + 暴露缺陷修复**：CDP 逐步验证 boot/上传/SSE/历史/图层/撤销重做/局部替换/抠图/文生图/素材/批量/错误态/375-768-1440/刷新；修复历史保留上限导致的计数误判、撤销与写回并发 409、素材缩略图无 JWT 401、结果 blob 提前 revoke 的 `ERR_FILE_NOT_FOUND`，并以回归测试锁定（LayerPanel/App/ToolConsole/client）。证据 `docs/evidence/e2e-full-report.json`（pass=true、14/14、errors=0）。

## 已完成（2026-11-30 process 批次）
- [x] `P0 补齐` — 汇总 `docs/test-report.md`、归档真机截图、刷新 README 现状与文档索引
- [x] `P1 real-provider-verification` — 脱敏就绪脚本 + 边界测试；无 Key 标 NOT RUN，不声称实跑
- [x] `P2 pg-state-persistence` — owner/quota/asset_meta 落 PG；真并发测试 + `FOR UPDATE` 静态守卫 + 进程锁；judge/security 整改完成
- [x] `P3 frontend-adaptation` — 文生图无图 UI、历史面板、素材元信息、SSE 四步进度、结果图 JWT blob URL
- [x] `安全整改` — 导出端点 IDOR 404、换背景同步/SSE 配额与审计、prod fail-closed、默认密钥拒绝、CORS 可配
- [x] `P5 私有化部署` — compose 资源上限与必填密钥、部署脚本、架构/部署文档、可复用真机视觉验证脚本
- [x] 初代 10 个 mini-feature（tool-console / batch-console / provider-flux / security-hardening / vitest-base / bg-asset-library / usage-quota / session-history / text-to-image / bg-asset-calibration）
- [x] `sam-segmentation` — rembg u2net 自动主体分割替代中心矩形；SAM 点选按 rembg 2.0.57 真实 API（`cv2.warpAffine`/dict prompt/`transform_masks`）接线；失败缓存防下载 DoS；`matting_provider` 白名单；judge r2 闭环 B1–B4（详见 `docs/specs/sam-segmentation/progress/sam-segmentation.judge-r2.md`）
- [x] `测试库隔离` — `tests/conftest.py` 改为每次运行独立临时 SQLite（跑完即删），修掉 `hist_*` 配额跨运行累积导致的 `test_b1_limit_truncates` 假失败
- [x] `history-persistence` — 编辑历史写穿 `edit_history` 表（ts/tool/image_id/result_id/meta JSON），启动按 id 升序回放并截断每人 200 条；DB 故障降级内存；测试 `test_s5_history_survives_restart`（先红后绿）
- [x] `whitebg-prompt` — 白底意图/默认白底 prompt 加强约束（纯白 #FFFFFF、无阴影、主体原像素保留）+ 负面词合并；非白底原样透传（`docs/specs/whitebg-prompt/contract.md`）
- [x] `point-fallback` — SAM 不可用时按点种子走 GrabCut（仅前景自动补背景种子），SAM/GrabCut 共用「最后一个点」极性；已修复 `_corner_points` 对 numpy 数组画圆的旧崩溃
- [x] `SAM 点选真机` — 本地已缓存 `sam_quant` 权重（约 112MB），opt-in 门禁 `RUN_SAM_REAL=1 pytest tests/test_point_fallback.py -q` **7 passed**；真机 mask coverage 0.8977、背景点 255/主体点 0（`docs/evidence/live-sam-real.json`）
- [x] `quota-tiers` — free/pro/max 多档配额：服务端 `USER_PLANS` 覆盖 JWT claim、高水位防切档清零、GET /usage 纯读、单图/批量/SSE 全链路计量；judge/security 整改见 `docs/specs/quota-tiers/progress/quota-tiers.review.md`

## 已完成（2026-12-01 用户确认批次，按序全部完成）
> 每项都是独立 mini-feature：先写回归测试（先红后绿）→ 实现 → judge/security 按触发条件评审 → 全量 pytest/vitest/build → 更新 HANDOFF/test-report → 单 commit ≤12 文件。UI 改动均做了 CDP 真机视觉验证（375/768/1440 尺寸/渲染数/控制台错误）。

- [x] **01 真实模型白底成品复测与端到端调参**（最高优先）
  - 用 `FORCE_MOCK=false` + DashScope 真机跑「白底 prompt 强化 + u2net/SAM 选区」，产出成品图；逐步调 prompt/mask 直到深色商品主图四角纯白、主体像素保留、中心无深色残留。
  - 证据落 `docs/evidence/`（含尺寸/像素采样/错误数），写入 `docs/test-report.md`；未达标则如实标注具体失败模式，不声称完成。
- [x] **02 FLUX Fill 与文生图真实 provider 接入**（FLUX 因无有效 Key 标 NOT RUN；DashScope 文生图真机通过）
  - FLUX Fill 真机跑通（当前只接了 DashScope）；`text_to_image` 接真实 provider（Mock 之外），缺 Key 标 NOT RUN 并测试 fail-closed。
  - 契约 `docs/specs/provider-real-generation/`，回归 `test_provider_*`。
- [x] **03 安全 follow-up（security-reviewer 既有问题）**
  - 上传端点 MIME/大小/像素上限 + PIL `verify()`（解压炸弹）；`APP_ENV` 默认 dev 下的配额 fail-open 改按外部 DB 是否配置判定；owner 严格模式 + 旧数据回填；`routes_edit.py` ValueError 文案白名单回显；MinIO 默认凭证纳入生产护栏；`pip-audit`/npm audit 依赖扫描入 CI。
  - 每项需 security-reviewer 复审 0 moderate；契约 `docs/specs/security-followup/`。
- [x] **04 图层系统 / 撤销重做（对齐参照项目）**
  - Konva 图层树（可见/锁定/顺序/重命名）+ 操作历史撤销重做；与后端 `edit_history` 关联，跨刷新恢复。
  - 契约 + ui-designer 出稿 + CDP 真机验证（375/768/1440 断点尺寸、图层数量、无控制台错误）。
- [x] **05 compose 真机部署验收**
  - 私有化 compose 起全栈：PG/MinIO/Redis/后端/worker/前端；跑 `scripts/deploy.ps1`、迁移与种子落库、端到端上传→编辑→导出 ZIP、资源上限与必填密钥生效。
  - 证据截图 + HTTP/日志留档 `docs/evidence/`；起不来则写明环境限制与需本地复核项。
- [x] **06 编辑历史保留策略**
  - `edit_history` 加 TTL/归档（按用户保留最近 N 条或 M 天，超限归档/清理），与内存 200 条上限对齐；DB 迁移与回放测试。
- [x] **07 订阅计费闭环**（judge/security blocker 已闭环，详见 `docs/specs/billing/progress/billing.review.md`）
  - 在 `quota-tiers` 基础上做套餐签发/变更的服务端入口（配置或最小管理端）、变更审计日志、前端套餐切换提示；沿用高水位防切档清零。
  - 契约 `docs/specs/billing/`，端到端测试覆盖升级/降级/作废 token。

> push 需用户单独确认；以上任务确认后由 AI 全自治推进，不在中间环节反复询问。

## 已完成（早期骨架）
- [x] 七层 Agent 框架移植（Python/React-Konva）
- [x] ADR：ui-stack、workflow-modes
- [x] 后端工具层 `edits/`、`tools/`、`ratios.py`；Agent 编排 `agent/graph.py`
- [x] 接口 `routes_tools.py`（工具清单 / 单图 / 批量 ZIP）
- [x] 中间件接入公共栈 D:\infra（PG / Redis / MinIO）

## 规则
- 一次一个 mini-feature；未批准契约不开工
- 单 commit ≤12 文件；每条 `@s` 场景必须有验证
- UI 改动必须做真机视觉验证（`scripts/visual_check.mjs`），不许只看 HTTP 200
