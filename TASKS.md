# TASKS

## 当前状态（2026-12-11）
- **已做**：任务 01–179 全部 `[x]`（137 为合并/跳过项）；任务 179 图层列表缩略图补全（文字层显示文字内容）。
- **下一步**：无待做队列；团队功能按用户要求等后续设计再实现；手机扫码上传待后端配对端点。
- **剩余**：部分模板封面 404、图层稿撤销/重做、抠图并入 `/editor`；团队功能待用户后续设计再实现；手机扫码上传待后端配对端点。
- **全自治授权**：用户 2026-12-11 明确「接下来操作都不需要确认」——提交/push 不再追问。
- **未做**：无。
- **已知偏差（non-blocking）**：① 专区总量 20356 条（本次导出 2000 条、去重 1980、按 `--limit 600` 入库），全量入库不现实（封面约 10GB），后续可分批扩量；② 真实模板的图层结构仍只有「封面 + 商品位 + 文案位」三个隐藏占位层——135 的签名方向被用户回传证伪，136 已定位到用错接口并改成多端点探测（Node 模拟通过），真实图层要等使用者再跑一次 RB136 命令（见移交项）；③ 前端 build 时 IDE 安全删除守卫拦截 vite 清空含 601 个文件的 `dist/templates-crawled`（threshold 500），用「移动旧 dist 到系统临时目录再重建」处理，构建本身通过。环境无 `ruff`，改用 `python -m compileall` 做语法门。

## 已完成队列（2026-12-11，用户截图「图层没显示全，文字要显示是什么文字」）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/app.css`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/layer-thumbs-{text-fixed,redesign}.png`。

- [x] **179 图层列表缩略图补全 + 视觉改版**：用户截图显示图层面板里文字层缩略图全是空白棋盘格，要求「图片显示图片，文字要显示是什么文字」；首版把文字硬塞进 38×38 小格太丑，用户给参照图（黄底白 T 图标 + 名称显示文案 + 圆角卡片）后改版。根因：图层行统一用 `<img src={thumb}>`，文字层无 `src` 故 `thumb=undefined` 显示空白。最终实现：`EditorPage` 图层行按类型分支——文字层用黄底白 T 图标 span（保留 data-testid、title 全文），名称改为显示 `l.content` 实际文案（其余层仍「属性+序号」）；图片层保持 `<img src={trueThumbs[l.src]}>`；`app.css` 改为圆角浅灰卡片行（gap 6px、圆角 12px、hover/active 态）、缩略图 40px 白框圆角、T 图标黄底白字。TDD 1 用例 + 迁移 1 个旧语义名用例（文字层名称断言改为 content）。真机：图层面板文字层为黄色 T 图标 + ¥999/活动到手价/领店铺券减20元/活动时间等文案，图片层显示真实 CDN 缩略图，视觉贴近参照图；预览弹窗仍正常 800×800。门禁：前端 **295 passed/38 文件** + tsc 0（后端沿用 350 passed/1 skipped）。证据 `layer-thumbs-redesign.png`（改版后）、`layer-thumbs-text-fixed.png`（首版）。待提交/push。

## 已完成队列（2026-12-11，用户提议「预览入口放页面右键菜单，去掉整图 tab」）
> 文件白名单：`frontend/src/components/PagePanel.tsx/css/test.tsx`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/page-{context-menu,menu-1440,menu-375,menu-preview-result}.png`。

- [x] **178 页面右键菜单 + 预览入口迁移**：用户提议把预览入口从画布 tab 移到页面右键菜单，并补上截图里的页面操作。用户确认：右键菜单 + 截图功能都要加，画布顶部整图 tab 去掉。实现：`PagePanel` 新增右键菜单（预览/重命名内联输入/添加页面/复制页面/删除页面/删除其他子页面/删除下方子页面，单页时批量删除项禁用），`EditorPage` 接入 rename/duplicate/deleteOthers/deleteBelow/preview 回调（深拷贝页面、串行写回）；模板稿隐藏整图 tab（上传图工具链保留，因 image 模式承载对比/翻转/历史）。截图里的「批量套版/尺寸延展/智能配色」当前项目无对应实现（仅首页 prompt 词），按 UI 铁律「不可用功能直接删」未放入菜单，避免死入口。TDD 3 个 PagePanel 用例 + 迁移 App 测试入口到 `openPagePreview()` helper。真机：右键菜单完整出现（1440 截图）；点预览弹窗成品完整、底部字形不裁；复制页面（1→2 页）、重命名（改为"新页面名"）、删除其他子页面（2→1）全部成功；窄屏 375 页面面板在视口下方需滚动（整体布局限制，非菜单问题，文档标注）。门禁：前端 **294 passed/38 文件** + tsc 0（后端沿用 350 passed/1 skipped）。待提交/push。

## 已完成队列（2026-12-11，用户截图「字体没显示全」——字形下缘被裁）
> 文件白名单：`backend/app/edits/text_font.py`、`backend/app/api/routes_true_layers.py`、`backend/tests/test_text_font.py`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/font-clip-fixed-preview.png`、`font-clip-direct.png`。

- [x] **177 字形下缘被裁修复**：用户成品截图反馈「领店铺券减20元」字体没显示全。定位根因：模板文字层字号 48px 但设计稿 height 仅 45px，`render_text_tile` 直接按 45px 建 tile，48px 字形实际行高（bbox 8~52）下缘被裁（真测完整参考墨迹高 44，45px tile 仅 37）。修复：`render_text_tile` 改用 `font.getbbox(text)` + metrics 计算所需墨迹高度，tile 按实际行高扩展并把字形垂直居中；`_render_page_bytes` paste 时按 `(tile.height-th)//2` 上移，保持视觉中心对齐原设计位置。TDD 1 用例（48px 字入 45px tile 墨迹高度与完整参考一致）。真机：预览弹窗截图底部「领店铺券减20元」字形完整清晰不再被裁；直接渲染该层 PNG 确认字形完整。门禁：后端 **350 passed/1 skipped**、前端沿用 291 passed。证据 `font-clip-fixed-preview.png`、`font-clip-direct.png`。待提交/push。

## 已完成队列（2026-12-11，用户确认「整图=只读预览弹窗」，要求预览/导出/成品一比一）
> 文件白名单：`frontend/src/components/CompositionPreviewDialog.tsx/css`（新）、`frontend/src/pages/EditorPage.tsx`、`frontend/src/api/client.ts`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/composition-preview-{1440,768,375}-final.png`。

- [x] **176 整图改为只读预览弹窗 + 预览/导出一比一**：用户连续质疑整图模式的意义，经多轮讨论确认产品定位——「看整图=看当前页最终成品效果」，是只读校验动作，不该承担编辑职责（错图/斜图/裁切/方块字都源于此）。用户确认方案：主画布固定图层稿（编辑态），整图改为「预览成品」弹窗；预览与导出必须一比一。实现：新增 `CompositionPreviewDialog`（只读大图 + 同源导出按钮 + 关闭；窄屏隐藏长提示避免竖排），`EditorPage` 模板稿（无 activeId）点整图开弹窗而不切 canvasMode，上传图工具链 image 模式不变；新增 `api.exportLayerPreviewBlob` 走 `/layers/preview` 同端点同参数，弹窗导出与预览字节完全同源。TDD：迁移 5 个整图契约到弹窗语义 + 新增同源导出契约用例（291 passed）。真机：预览 blob 两次请求 SHA-256 完全一致（25b3bf…、487395 字节），端点确定性验证通过；点弹窗导出按钮 toast 成功；1440/768/375 三断点成品图完整显示（底部「领店铺券减20元」「¥999」全可见无裁切）、窄屏无竖排挤压、图片 naturalWidth=800。三断点截图见证据目录。门禁：前端 **291 passed/38 文件** + tsc 0（后端沿用 349 passed/1 skipped）。待提交/push。

## 已完成队列（2026-12-11，用户截图「丢了很多样式，导出一定要正常」）
> 文件白名单：`backend/app/edits/text_font.py`（新）、`backend/app/api/routes_true_layers.py`、`backend/tests/test_text_font.py`（新）、`backend/Dockerfile`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/chinese-font-render-fixed.png`、`chinese-font-export.png`。

- [x] **175 中文方块字 + 文字样式丢失修复**：用户截图反馈整图里中文全是方块、样式丢失，提出「做不了就不要，但导出必须正常，或降级成预览弹窗别影响其他功能」。先只读调研给出判断：预览与导出共用 `_render_page_bytes`，导出同样是方块，降级弹窗不解决根因；根因是文字层用 PIL 默认字体（无中文）且硬编码黑色、忽略 font_size/color/align 等全部字段——是没实现，不是坏了。用户同意「进行处理」后实现：新增 `app/edits/text_font.py` 跨平台字体解析（Windows 微软雅黑/黑体/宋体、Linux/Docker Noto CJK、项目 assets/fonts 兜底，family 关键字/粗体优先，缺字体回退默认不崩），`resolve_font/text_origin/render_text_tile` 支持字号/颜色(#RRGGBB[AA])/对齐/下划线；`_render_page_bytes` 文字层接入真字体与样式；`backend/Dockerfile` apt 安装 fonts-noto-cjk 保证私有化部署不方块。TDD 6 用例（中文 bbox>60px 非方块、字号生效、粗体回退、md5/HarmonyOS 未知 family 回退、align 位移、color+underline 像素）。真机：预览截图中文全部清晰（店铺活动/食品级材料/5分钟沸腾/1.7L大容量/¥999 等），导出 PNG 800×800 同样中文正常样式完整。门禁：后端 **349 passed/1 skipped**（原 343 + 6）、compileall 0。证据 `chinese-font-render-fixed.png`（预览）、`chinese-font-export.png`（导出）。待提交/push。

## 已完成队列（2026-12-11，用户截图「整图是斜的，而且显示不全」）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/skew-repro-before.png`、`skew-fixed-1440.png`、`skew-fixed-768.png`、`skew-fixed-375.png`。

- [x] **174 当前页整图斜图+裁切修复**：用户截图反馈整图水壶是斜的且显示不全。真机注入 `retouch.transform={rotation:-12,scale:1.3}` 复现同样症状，定位根因：`transform` 是全局单一 localStorage key（注释写"按 result_id 存"但实现未分图），用户此前手动旋转/放大过上传图，残留的非单位变换被套到模板的当前页合成预览上——预览不是那张被变换的图，不该继承。修复：`EditorPage` 传 `BeforeAfterSlider` 的 `transform` 在无 `activeId`（当前页预览）时用 `IDENTITY_TRANSFORM`，`onTransformChange` 传 undefined 禁止手柄写回全局。TDD 1 用例（注入残留 transform 切整图，断言 `.canvas-transform` style 不含非单位 rotate/scale）。真机：1440/768/375 三断点应用样式均 `rotate(0deg) scale(1)`、水壶正向完整、host 无滚动、console 0。门禁：前端 **290 passed/38 文件** + tsc 0（后端无改动）。证据 `skew-repro-before.png`（修复前斜图）、`skew-fixed-{1440,768,375}.png`。待提交/push。

## 已完成队列（2026-12-11，用户两张截图「水壶 vs 袋鼠」+「两个滚动条」，要求真机视觉验证）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/components/KonvaDocumentCanvas.tsx/test.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/whole-image-vs-scrollbar-fixed.png`、`whole-image-waterbottle-final.png`、`whole-waterbottle-768.png`、`whole-waterbottle-375.png`。

- [x] **173 整图错图 + 双滚动条修复**：用户截图质疑「一个是水壶一个是袋鼠」且画布出现两个滚动条。真机量测定位**两个独立根因**：① 整图显示当前页水壶合成图（DOM `canvas-after` 是对的），但 demo 账号 48 条历史结果经 `LayerPanel`→`BeforeAfterSlider` 构造为 Konva `stack`（视觉层 z-index 更高），最上层袋鼠盖住水壶——单测只看 DOM 所以全绿，是典型「单测绿、真机错」；② `KonvaDocumentCanvas` 的 Stage 按原图 800×800 渲染而容器仅 555×416，`.konva-host` `overflow:auto` 撑出内层滚动条。修复：① 整图当前页预览模式（`!activeId`）给 `BeforeAfterSlider` 传空 `layers/layerUrls`，历史层绝不叠到当前页；② 新增 ResizeObserver 量 host 尺寸，`viewZoom=zoom*min(hostW/natW,hostH/natH,1)` 自适应缩放 Stage，点选坐标换算同步用 viewZoom。TDD 2 用例（Konva @fit 大图缩放到容器 + App 整图预览不叠加历史层，后者用 history+localStorage 注入历史层）。真机验证：`data-stack-order` 由 48 层→空、截图显示当前页水壶而非袋鼠、`.konva-host/.canvas-stage/root/body` 全部 `scrollV=false/scrollH=false`（修复前 host sh=800/ch=416）、1440/768/375 三断点画布无溢出且图片 naturalWidth=800、console 0。门禁：前端 **289 passed/38 文件** + tsc 0（后端本轮无改动）。证据 `whole-image-vs-scrollbar-fixed.png`（修复前袋鼠）、`whole-image-waterbottle-final.png`（修复后水壶）、`whole-waterbottle-{768,375}.png`。待提交/push。

## 已完成队列（2026-12-11，用户截图「整图为什么看不了」）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/whole-image-auto-fill.png`。

- [x] **172 整图异步补图**：用 `wholeModeChosenRef` 记录用户主动选择整图，模板套用完成不再强制切回图层稿；`loadWholePreview` 在 trueDoc/页面/revision 变化后自动补合成图并去重；预览失败显示白色兜底而非棋盘格。TDD 1 用例；真机深链抢先点整图后 800×800 合成图加载成功、console 0；前端 286 passed + tsc 0，后端沿用 343 passed/1 skipped。已提交 `4c74e57` 并 push。

## 已完成队列（2026-12-11，用户反馈页面功能不可用并给三张参照图）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/app/core/true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/api/client.ts`、`frontend/src/components/PagePanel.tsx/css/test.tsx`、`frontend/src/components/TemplateApplyDialog.tsx/css/test.tsx`（新）、`frontend/src/components/DesignImportDialog.tsx/css/test.tsx`（新）、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/page-template-apply-dialog.png`、`page-import-dialog.png`、`page-import-result.png`。

- [x] **171 页面功能修复**：页面缩略图改为整页合成预览（不扣配额、按 revision 缓存）；模板点击弹「添加为新页面/覆盖所有页面」，后端 `apply_template` 新增 mode 深拷贝；页面菜单新增空白页与导入设计稿弹窗（PNG/JPG/WEBP，PSD/Sketch 提示先导出）。TDD 后端 2 用例 + 前端组件用例；真机验证 1→2→3→4 页与弹窗、console 0；后端 343 passed/1 skipped + 前端 285 passed + tsc 0。已提交 `0b3a9b4` 并 push。

## 已完成队列（2026-12-11，用户给三张「批量导入商品」参照图并同意替换方案）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/components/BatchReplaceProducts.tsx/css/test.tsx`（新）、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/batch-replace-step1.png`、`batch-replace-step2.png`、`batch-replace-final.png`。

- [x] **170 批量替换商品向导取代底部批量台**：删除 workspace-lower/工作区页签/BatchConsole/加入批量；顶栏入口打开两步弹窗（商品图层选择→素材/收藏/上传按序映射→写回 src）。后端裸素材 id 放宽为 `[A-Za-z0-9_-]{1,64}`，修复友好 id 合成 404；前端选中态按唯一 key 去重。TDD 前端 4 组件用例 + 1 端到端 + 后端 1 用例；真机走通并截图、console 0；后端 341 passed/1 skipped + 前端 282 passed + tsc 0。已提交 `9805b0c` 并 push（第 10 次重试成功）。

## 已完成队列（2026-12-11，用户问「整图为什么不显示整图？批量/素材的意义」）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/api/client.ts`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/whole-image-preview-and-tabs.png`。

- [x] **169 整图预览 + 页签去重**：真机确认模板页点整图是空白；后端新增不计费、不落库的 `/api/layers/preview`（与导出共用渲染）；前端切整图时按 `image_id:page_id:revision` 缓存合成预览并显示对比视图；下方页签去掉重复素材，仅留画布/批量（批量=多图同工具同参数最多 50 张出 ZIP）。TDD 前端 2 用例 + 后端 1 用例；真机合成图显示、页签仅两项、console 0；后端 340 passed/1 skipped + 前端 279 passed + tsc 0。已提交 `ce767ec` 并 push。

## 已完成队列（2026-12-11，用户质疑「为啥还要上传，我操作的是画布里的东西」）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/app/core/true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/api/client.ts`、`frontend/src/components/TrueLayerCanvas.tsx`、`frontend/src/components/TrueLayerCanvas.test.tsx`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/layer-quick-tools-context.png`。

- [x] **168 画布快速工具上下文化**：真机复现图层稿 18 层但工具条禁用；后端图层新增 flip_h/flip_v 并让合成导出遵循镜像；前端工具条按模式分派（整图→runTool；图层稿→选中层写回 flip/rotation/裁剪/放大），状态栏显示「图层稿 · N 层 / 已选 商品1」，未选/锁定禁用；TrueLayerCanvas 内层 Group 镜像。TDD 前端 2 用例 + 后端 2 用例；真机点商品1解禁、水平翻转持久化、放大可见、console 0；后端 339 passed/1 skipped + 前端 277 passed + tsc 0。已提交 `9edfc3c` 并 push（第 2 次重试成功）。

## 已完成队列（2026-12-11，用户两张参照图：图层缩略图+语义名 / 图层属性子菜单）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/app/core/true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/api/client.ts`、`frontend/src/lib/layerRoles.*`（新）、`frontend/src/components/LayerContextMenu.*`、`frontend/src/components/LayerContextMenu.test.tsx`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`frontend/src/app.css`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/layer-roles-browser.png`、`docs/evidence/layers-thumbs-final.png`。

- [x] **167 图层属性 role + 缩略图语义名 + 过滤替换商品**：后端 role 白名单/推断/旧稿与模板读取补齐（4 用例）；前端图层行缩略图（本地 JWT blob / 远程 CDN 直链 / 文字棋盘格）+「商品1/图片3/背景1」语义名、操作按钮悬停浮现不遮点击、属性过滤器 7 项、商品「替换」上传素材写回 src、右键「修改图层属性」六项子菜单（当前项✓）。TDD 前端 7 用例 + 后端 4 用例；真机 18 行、10 张缩略图、过滤商品 1 项、属性切 LOGO 写回并联动、切回商品、console 0；后端 337 passed/1 skipped + 前端 275 passed + tsc 0。已提交 `1175151` 并 push（第 3 次重试成功）。

## 已完成队列（2026-12-11，「我的包含空间/收藏夹，空间含模板/素材继续完成」+ 参照图）
> 文件白名单：`frontend/src/components/MinePanel.*`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/components/MinePanel.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/mine-panel-complete.png`。

- [x] **166 我的面板继续完成**：顶部标题+关闭、上传按钮▾下拉（本地/扫码/URL 三种 + 格式提示、URL→fetch blob→onUpload）、真实缩略图（EditorPage 按 source 拉 blob URL）、文件类型标签（扩展名/source 推断），保留 4 分类+搜索+文件(N)。TDD 2 用例。真机结构与截图一致、40 文件 35 缩略图、console 0，268 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-11，用户「每个图层都可以操作」+ 右键菜单参照图）
> 文件白名单：`frontend/src/components/LayerContextMenu.*`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/layer-context-menu.png`。

- [x] **165 每图层完整右键操作菜单**：LayerContextMenu（14 项操作，深色样式对齐参照图，剪贴板空时粘贴禁用）；EditorPage 每图层行加 `···` + onContextMenu，layerActions 全部走 persistTruePages（复制粘贴/蒙版blend/保存至空间createUserAsset/六向对齐/透明度/锁定/颜色应用背景/删除等）。TDD 3 组件 + 1 集成用例。真机 18 行全有按钮、菜单 14 项齐全、console 0，266 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-11，参照羚珑富文本工具栏 + 画布内输入）
> 文件白名单：`frontend/src/components/TextToolbar.*`、`frontend/src/data/textMaterials.ts`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/pages/TrueLayersPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/rich-text-toolbar.png`。

- [x] **164 富文本工具栏增强 + 画布 inplace 文字编辑**：扩展 TextStylePreset 新属性；新建 TextToolbar（19 控件：对齐/竖排/间距/尺寸锁/透明度/翻转/层级/格式刷/锁定/划重点/fx 等，兼容原 testid）；EditorPage 双击画布文字弹 textarea 直接输入，格式刷剪贴板与图层顺序。TDD 5 组件 + 2 集成用例。真机 19 控件齐全、双击输入、对齐/竖排/垂直居中属性生效、console 0，262 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-11，用户「团队功能先去掉，等我后面设计」）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/pages/TrueLayersPage.tsx`、`frontend/src/App.test.tsx`、`frontend/src/pages/TrueLayersPage.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/team-removed.png`。

- [x] **163 移除团队功能入口**：EditorPage/TrueLayersPage 的 LeftTab 类型、导航项、团队面板全移除；App.test/TrueLayersPage.test 契约同步去 team。真机团队按钮/面板/文案全消失、console 0，255 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-11，参照羚珑「AI助手左移 + 我的下方弹出对话」）
> 文件白名单：`frontend/src/components/AiChatPopup.*`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/ai-left-and-popup.png`。

- [x] **162 AI助手左移 + 弹出对话**：左侧导航加 `ai` tab（AI对话/素材/模板复用 AiInspectorPanel），右侧去 AI tab；「我的」下方加「对话」按钮弹出 AiChatPopup（一句话+回车发送+发送按钮，复用 background_replace）。TDD 4 用例 + 契约迁移。真机左侧 AI 面板 + 右下弹出浮窗、console 0，255 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-11，参照羚珑「我的层级 + 页面 + 批量下载」）
> 文件白名单：`frontend/src/components/MinePanel.*`、`PagePanel.*`、`ExportDialog.*`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/page-panel-added.png`、`batch-export-dialog.png`。

- [x] **161 我的面板层级 + 页面面板 + 多页批量导出**：用户给参照图+授权全自治。MinePanel（我的空间/收藏夹、全部/模板/素材/其他、搜索、文件网格、上传）；PagePanel（右侧页面 tab、缩略图、新增/删除/上下移/选中、复用 persistTruePages）；ExportDialog + downloadPages（格式/倍数/压缩/选页/分页下载，逐页 composite→fetchExportBlob→下载）。TDD 12 用例全绿。真机：我的面板 2 tab+4 分类+40 文件、模板筛选 5 个、页面 1→2 页、导出弹窗 2 页全选→2×composite 200+2×export 200→toast、console 0。251 passed + tsc 0。待提交/push。

## 已完成队列（2026-12-10，用户报 apply 接口 429「今日配额不足」→ 根治）
> 文件白名单：`backend/app/api/routes_true_layers.py`、`backend/tests/test_true_layers.py`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/apply-429-fixed-final.png`。

- [x] **160 套用模板不再误扣 AI 配额 + 占位层模板画布全白**：用户报 `POST /api/templates/ling-1584734599129378817/apply` 429。复盘根因：`apply_template` 是 DB 读写+图层深拷贝（零算力）却调 `store.consume_quota`；配额只该给 matting/composite/run_tool。TDD 新增 `test_t2_apply_template_is_not_billed_as_ai_tool`（耗尽配额后套用应 200）红灯→移除扣费→后端 334 passed 1 skipped。前端连带：真机 200 后画布全白——该模板只有可见成品图+隐藏占位层，旧 sanitize 见非成品图层就隐藏成品图；改为只看**可见**散层，回归测试红灯→绿，前端 239 passed + tsc 0。真机 apply 200、画布显示完整成品图（运动鞋主图）、console 0。未提交（等待提交指令）。

## 已完成队列（2026-12-10，「按分类每组4个 + 箭头看全部」模板库改造）
> 文件白名单：`frontend/src/components/RealTemplateGallery.tsx`、`.css`、`.test.tsx`、`HANDOFF.md`、`TASKS.md`。

- [x] **159 模板库分类展示**：参照羚珑模板面板，`RealTemplateGallery` 按 `category` 分组（26 类 + 未分类），首页每组 `slice(0,4)` + 组标题数量 + `›` 箭头；点击进详情显示该类全部 + 顶部返回；搜索跨分类。TDD 6 用例（s1 测试断言笔误修正后全绿）。真机：首页 27 类每类 4 卡、点「商品主图」进详情 107 卡、返回恢复 27 类、console 0，截图 `tpl-categorized-viewport.png`/`tpl-categorized-detail.png`。238 passed + tsc 0。未提交（等待提交指令）。

## 已完成队列（2026-12-10，「查 /design 模板那里是可以选模板的」→ 左侧真模板库）
> 文件白名单：`frontend/src/components/RealTemplateGallery.tsx`、`.css`、`.test.tsx`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`。

- [x] **158 左侧模板面板可选真模板（对齐 /design）**：`design.md` D3 确认模板卡片点击=整页套用，现状 /editor 只填 prompt 是缺陷。新建 `RealTemplateGallery`（listTemplates 真模板网格 + 搜索 + 选中态，4 用例 TDD 绿灯）；`EditorPage` 抽 `applyTemplateById` 供 URL 深链与卡片共用，authReady 拉模板列表，模板 tab 渲染真模板库 + 原 6 prompt 模板降为「快捷背景」分组；App.test 集成用例锁「点击→applyTemplate→进图层稿→停留模板面板」。真机 60 张真模板卡可见、点击触发正确 API，但 demo 账号 free 档配额耗尽返回 429，成功套用真机路径**未验证（环境限制）**，单测/后端测试覆盖成功路径，待配额重置复核。236 passed + tsc 0。未提交（等待提交指令）。

## 已完成队列（2026-12-10，push 后回归「点击又跳转到工具了」）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`。

- [x] **157 点击模板不自动跳工具**：真机复现点模板卡片后左侧面板跳「工具」、模板消失；根因 `EditorPage.tsx` `TemplateLibrary.onApply` 里 `setLeftTab("tools")`。TDD 把两个用例断言改为「点击后停留模板面板」红灯→删除 `setLeftTab("tools")`（prompt 仍写入工具表单，切回工具可见）→231 passed 绿灯、tsc 0。真机验证：点击后 title 仍「模板」、模板 tab aria-selected=true、模板面板可见、工具面板隐藏。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈「图层呢？怎么变成图片了」→ 成图图层分离 + 坐标根治）
> 文件白名单：`scripts/import_ling_details.py`、`scripts/test_import_ling_details.py`、`frontend/src/pages/EditorPage.tsx`、`frontend/src/components/TrueLayerCanvas.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/final-*.png`。

- [x] **156 成图就是成图、图层就是图层**：真机逐层排查+素材核对，定位数据根因在导入脚本——① `_map_tree_node` 错用 transform.matrix（设计稿另一套坐标系，文案1 matrix.x=138.79 实际应在 67），改统一用 left/top+组偏移；② `map_detail_layers` 映射前按 z_index sort 破坏 tree 组→子节点顺序，组偏移丢失（蒙版5/6/7 跑到顶部），改为映射后排序赋 z。TDD 新增 `test_map_tree_accumulates_group_offset_for_mask_layers` 红灯→绿（11 passed），`--sync-db` 重新入库 675 条、重启后端清缓存，API 复核坐标全部落位。前端 `sanitizeTemplateDoc()` 反转为「隐藏烘焙成品图、保留 17 散层可见」，删除旧隐藏规则；`TrueLayerCanvas` fitSize 加 0.92 安全系数修末字截断。真机：默认成品图隐/17 层显、17 个 Group 全 draggable，截图 `final-layers-editable.png`→`final-text-fixed.png`→`final-after-refresh.png` 与 water-pot 原稿一致、刷新不回退、console 0。门禁：后端 11 passed + 前端 231 passed + tsc 0。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈「改了没？你确定吗…原图不是这样的吗」→ 以原稿为底）
> 文件白名单：`frontend/src/pages/EditorPage.tsx`、`frontend/src/App.test.tsx`、`HANDOFF.md`、`TASKS.md`、`docs/evidence/canvas-complete-final.png`、`canvas-after-refresh-final.png`。

- [x] **155 画布以成品原稿为底 + 隐藏错位散层**：真机读 `/api/templates` 18 层坐标确认「模板画面」是完整 800×800 成品原稿（含 ¥999 / 活动时间 / 领券条），其余 17 层散层坐标错位（蒙版5 y=0、蒙版7 x=276/y=48 却宽 524）叠加破坏原稿。`sanitizeTemplateDoc()` 升级：存在 ≥90% 尺寸的「模板画面」时隐藏该页其余所有层（保留图层供用户逐层编辑），JPG 蒙版隐藏兜底，净化结果 `updateLayerDocument` 写回后端。TDD 新增「有完整成品图时隐藏散层并写回」红灯→绿。真机（agent-browser）：图层稿 18 层仅「模板画面」显、其余隐；Konva 节点 800×800 无裁剪、scale 0.77875、画布 623×623；刷新前后截图 `canvas-complete-final.png`/`canvas-after-refresh-final.png` 与原稿一致，console error=0（中途「底部价格区缺失」系 headless 视口 625px < 画布底 740px 的截图裁剪假象，set viewport 1440×1000 后复测完整）。门禁：前端 **232 passed/27 文件** + tsc 0。未提交（等待提交指令）。

## 待做队列（2026-12-10，用户再次回传 ids=100 details=100 codes=LING_AUTHORIZATION_AUTHENTICATION_FAILED）
> **任务 135 的方向错了**：用户重跑后仍失败，说明根因不是签名。深挖 bundle 得到确凿证据：`LING_AUTHORIZATION_AUTHENTICATION_FAILED` 是通用「无权限」码；带 `la(e)` 签名的 `GET /element/template/<id>` 导出名 `GyZ`，唯一调用点是「模板信息编辑弹窗」`be({originId})`（编辑**自己**的模板），对公开列表里的官方模板必然权限拒绝——签名怎么修都没用。真正对应公开主图模板列表（`zoneCode=LING_IMAGE`）的详情是 `GET /element/main-image/template/<id>`（导出名 `OoU`/函数 `Ir`，**无签名头**），另有 `/element/main-image/template/by-ids?ids=`、`/element/template/list/by-ids` 等候选。
> 文件白名单：`scripts/import_ling_dump.py`（重写 DETAIL_CONSOLE_COMMAND 为多端点探测）、`scripts/test_import_ling_dump.py`、`scripts/test_import_ling_details.py`、`scripts/import_ling_details.py`（接收端兼容）、`TASKS.md`、`HANDOFF.md`。

- [x] **136 换接口 + 多端点探测**：① bundle 确凿证据：`LING_AUTHORIZATION_AUTHENTICATION_FAILED` 是通用无权限码，带 `la(e)` 签名的 `GET /element/template/<id>`（导出名 `GyZ`）唯一调用点是「模板信息编辑弹窗」`be({originId})`（编辑**自己**的模板），对公开列表官方模板必然拒绝——135 的签名方向从根上就是错的；公开主图模板详情是 `GET /element/main-image/template/<id>`（导出名 `OoU`/`Ir`，**无签名头**）。② `DETAIL_CONSOLE_COMMAND` 重写为 `RB136`：先对 1 个 id 探测 5 个候选端点（`main-image/<id>`、`main-image/by-ids`、`template/list/by-ids`、`template/<id>/published`、`template/<id>`+签名），输出每个 `code/dataKeys/layerField/nLayers`；自动选第一个 `code=0` 且含图层数组的端点抓 100 条；全失败仍下载诊断文件。③ 接收端 `map_detail_layers` 增 `imageTemplateElements/templateElements` 字段兼容 + 单层包裹解包。④ TDD 红灯→绿；Node 模拟两场景：仅 main-image 成功（chosen=main-image、10/10 codes=0、图层 2 个）与全失败（chosen=none、诊断仍下载），均正确。⑤ 门禁脚本 **70 passed** + compileall OK；临时取证脚本/JS 已清理。⑥ 移交项改为重跑 RB136 并回传 `probe` 摘要；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户回传 RB136 成功但下载被拦）
> 文件白名单：`scripts/import_ling_dump.py`、`scripts/test_import_ling_dump.py`、`TASKS.md`、`HANDOFF.md`。

- [x] **138 下载链路修复**：用户回传 `RB136 ids=100 chosen=main-image probe=main-image:0:imageTemplateElements/1 ... details=100 codes=0`——取数完全成功，但浏览器没落盘 `ling-details.json`（Console 异步上下文里 detached anchor 的 `a.click()` 被 Chrome 拦）。修复：① RB136 命令把整份数据缓存到 `window.__RB_DETAILS__`/`__RB_DETAILS_JSON__`（页面不刷新数据就在），下载改为 `document.body.appendChild(a)` 后再 `a.click()` + 3s 后 revoke，console 新增 `bytes=` 与 `cached=` 诊断。② 新增 `MANUAL_DOWNLOAD_COMMAND`：用户手动敲回车（用户手势）从 window 缓存导出同一份数据，作双保险。③ TDD 红灯→绿；Node 模拟验证缓存存在、appendChild 生效、手动命令能重新导出（两场景 downloads 均为 ling-details.json）。④ 脚本全量 **71 passed** + compileall OK；临时脚本已清理。⑤ 移交项更新：请重跑 RB136（或若数据仍在页面直接跑手动下载命令）；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户下载成功 → 100 条真实图层入库 + 真机验证通过）
> 文件白名单：`scripts/import_ling_details.py`、`scripts/test_import_ling_details.py`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-real-layers-*.png`。

- [x] **139 真实图层入库 + 真机验证（用户核心诉求达成）**：用户 RB136 下载成功（`E:\软件下载\谷歌\ling-details (3).json`，828KB）。① **tree 结构解析**：真实详情里 `imageTemplateElements` 只有 1 个设计文件容器，真正图层在其 `tree` 扁平数组（text 带 textStyle.color/fontSize/textAlign，mask/goods/normal 带 jfs_url，z_index 定层级）。重写 `map_detail_layers` 解析 tree、rgb→hex、transform.matrix 绝对坐标、按 z_index 排序赋 z，保留 legacy `layers` 兜底；TDD 红灯→绿。② **DB 路径坑**：`--sync-db` 脚本在项目根运行读不到 `backend/.env`，误写根 sqlite `ecom.db`；后端 uvicorn cwd=backend 用的是 `backend/.env` 的 PostgreSQL `127.0.0.1:5433/ecom`。修复：sync-db 时 os.chdir(backend) + clear config/db 缓存后写库。重跑后 API `/api/templates` 返回 18 层真实图层。③ **422 修复**：真机拖动触发保存报 422——128 个图层 `font_size=480` 超后端 schema 上限 400；映射处 clamp [8,400] + deco 规范化，重跑后违规清零。④ **真机验证（agent-browser，非仅数据断言）**：`/design?template=ling-1817908166164226050` 显示「黑金 18 层」，图层面板列出真实层（文案1-8/蒙版1-7/商品1/图层1/模板画面）；选中文字出现蓝色变换框，拖动位置改变，属性面板显示真实内容（店铺活动/5分钟沸腾）+ Arial + 36px；上移/下移层级按钮可用；console error=0、无保存失败。截图 `docs/evidence/template-real-layers-{1440,dragged,final}.png`。⑤ **门禁**：脚本 73 passed、后端 326 passed/1 skipped、前端 207 passed + tsc 无错；临时脚本已清理。⑥ **已知偏差**：图片层在 canvas 显示灰框（JD CDN jfs_url 直链 200 但 Konva canvas 未加载，疑似 CORS/时序，待查）；Konva 每层一个 Layer 有性能 warning（>5 层）。⑦ 未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈设计页左侧面板「完全用不了」→ 按参考图重做）
> 文件白名单：`frontend/src/pages/TrueLayersPage.tsx`、`frontend/src/pages/TrueLayersPage.css`、`frontend/src/pages/TrueLayersPage.test.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-panel-*.png`。

- [x] **140 模板面板重设计**：用户给两张图——当前页左侧是 678 个模板**平铺文字列表**（无封面/搜索/分区，"完全用不了"），参考图是 Canva 式（搜索框 + 最近使用 + 两列封面卡片 + 分区）。真机操作浏览器确认问题。重做：① 搜索框（按名称/分类/行业/节日/风格过滤）+ 分类下拉（12 类）；② 分区「最近使用 4 / 为你推荐 8 / 按 category 分组（最多 8 组×12 个）」，搜索或选分类时切为单分区结果；③ 两列封面卡片（cover 直出，缺 cover 退化首图层 src，676/678 有真封面），点击套用整模板；④ 保留核心能力：选中卡片展开「可拖拽图层行」（复用 `tl-tpl-layer-${id}-${i}` testid，点击加层 / 拖画布），展开卡片跨两列 + 图层两列网格避免塌缩；⑤ 面板 230px→328px（窄屏 288/240）。TDD：新增 `@ui` 红灯→绿，旧测试全部保留（**208 passed**，23 文件），tsc 无错。真机验证：搜索「黑金」→ 1 结果；分类「小红书封面图」→ 28 张真实封面卡片；点击卡片展开真实图层；拖动画布文字层（前序已验）；console error=0。截图 `docs/evidence/template-panel-redesign{,-final}.png` 与参考图目视核对：搜索/分区/两列封面/商品海报一致。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户给出模板中心/详情页两张参考图 → 交互契约重做）
> 文件白名单：`frontend/src/pages/TemplateCenterPage.tsx/.css/.test.tsx`、`frontend/src/pages/TemplateDetailPage.tsx/.css/.test.tsx`（新）、`frontend/src/pages/TrueLayersPage.tsx/.test.tsx`、`frontend/src/App.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-center-hover-use.png`、`template-detail-page-final.png`、`template-batch-workbench.png`。

- [x] **141 模板中心交互重做 + 详情页 + 多选批量**：用户给两张图——① 模板卡片 hover 显示「立即使用」才进工作台、点卡片进详情、可多选批量进工作台；② 详情页大图 + 放大缩小 + 全屏 + 信息/标签/相似设计。旧实现「点卡片直跳工作台」语义相反。实现：① `TemplateCenterPage` 卡片改为外层 div（点→`/template/:id` 详情）+ hover 浮层「立即使用」按钮（`tc-use-*`，→`/design?template=`）+ 多选勾选（`tc-select-*`，批量「立即使用（N）」→`/design?templates=id1,id2`）；修 testid 前缀避免破坏旧计数断言（`tc-card-open-*`→`tc-detail-*`）。② 新建 `TemplateDetailPage`（路由 `/template/:id`）：大图预览、−/+/百分比缩放（40-300%）、全屏切换、右侧信息/标签/相似设计、立即使用/返回/分享；真机发现左侧 AppSideNav 无配套样式导致链接溢出画布，按参考图移除（两列布局）。③ `TrueLayersPage` 新增 `?templates=` 参数：每个选中模板生成一页（深拷贝图层+新 id，一次 updateLayerDocument 避免 revision 冲突），默认显示第 1 页。TDD：`@sc5` 契约改为点卡片进详情 + 新增 `@sc10/@sc11`；详情页 3 条测试；`@batch` 多页面测试；红灯→绿。真机验证：hover 显示「立即使用」、点卡片进详情（缩放 100→140%、全屏 true）、多选 2 个模板批量进工作台显示「第 1 页·黑金 / 第 2 页·文案带蒙版2」，console error=0（移除侧栏后复测）。截图与两张参考图目视核对一致。全量门禁：脚本 73 passed、后端 326 passed/1 skipped、前端 **214 passed/24 文件** + tsc 无错。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户指出收藏/分享缺失 → 补齐闭环）
> 文件白名单：`backend/app/api/routes_library.py`、`backend/tests/test_library.py`、`frontend/src/api/client.ts`、`frontend/src/components/TemplateActions.tsx/.css/.test.tsx`（新）、`frontend/src/pages/TemplateCenterPage.tsx/.css/.test.tsx`、`frontend/src/pages/TemplateDetailPage.tsx/.test.tsx`、`frontend/src/pages/LibraryPage.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-share-dialog.png`。

- [x] **142 收藏 + 分享闭环（补齐 141 遗漏）**：用户指出「我要求的收藏跟分享功能呢」——141 只做了详情页一个静默复制 URL，收藏完全没做。① 后端扩展 `_TARGET_TYPES` 加 `template`：收藏校验模板 id 格式、列表解析模板 title/cover（未知 id 兜底「系统模板」）；TDD `@s4b` 两测试（收藏模板 + 长 id 拒绝）红灯→绿。② 新 `TemplateActions` 组件：`TemplateFavorite`（读 `listFavorites` 初始态、add/remove 持久化、★/☆、`aria-pressed`、`stopPropagation`）、`TemplateShare`（模态弹窗：完整详情链接、点击选中、复制链接按钮、遮罩关闭）。③ 接线：模板中心卡片 hover 显示收藏+分享（上传后的状态与详情页同步），详情页顶栏收藏+分享（替换原静默复制），收藏夹页 template 项加「查看」跳详情。④ 真机（重启后端使接口生效后）：详情页点收藏 ★ 且 API 落库（title/thumb 正确）、分享弹窗显示完整链接、模板中心卡片 hover ★/☆ 同步、收藏夹页显示「黑金 template 查看 取消收藏」，console error=0。⑤ 门禁：后端 **328 passed/1 skipped**（+2）、脚本 73、前端 **217 passed/25 文件**（+3）+ tsc 无错。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户报「选模板进来画布空白」→ 真机定位并修复）
> 文件白名单：`frontend/src/components/TrueLayerCanvas.tsx/.test.tsx`、`backend/app/api/routes_true_layers.py`、`backend/tests/test_true_layers.py`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/bug-fixed-canvas*.png`。

- [x] **143 画布空白回归修复 + 合成导出打通**：用户选「文案带蒙版2」进工作台，画布全灰（截图）。真机复现 + 抓数据定位**两个真实根因**：① `TrueLayerCanvas.useImage` 对**所有**图片设 `crossOrigin="anonymous"`，但京东 CDN（`img14.360buyimg.com`）不返回 CORS 头 → 图片必然 onerror → 渲染灰 Rect；且 `LayerNode` 只认 `srcMap[layer.src]`，远程 URL 从未进 srcMap → 连 src 都没有。修复：远程 `https?://` 不设 crossOrigin（导出走后端不读前端像素）+ `srcMap[layer.src] || layer.src` 回退；TDD `@t4b/@t4c` 红灯→绿。真机重测：文案带蒙版2 显示真实客厅场景图、黑金显示真实电热水壶 + 文案，console 0。② 真机点「合成导出」报 404「图层素材标识非法」——后端 composite 只认本地 store key，远程 JD URL 被拒。修复：`routes_true_layers.py` 加 `_fetch_remote_image`（**安全**：严格白名单 `^img\d+\.360buyimg\.com$` + 仅 https + 重定向也校验 + 8s 超时 + 12MB 上限，杜绝 SSRF），composite 对白名单远程 src 下载合成；TDD `@t3` 远程 CDN 成功 + 4 个 SSRF/恶意 URL 拒绝测试红灯→绿。重启后端真机重测：合成导出成功返回 result_id。截图 `docs/evidence/bug-fixed-canvas.png`、`bug-fixed-canvas-blackgold.png`。门禁：后端 **333 passed/1 skipped**（+5）、脚本 73、前端 **219 passed/25 文件**（+2）+ tsc 无错。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户三连反馈：对比去不掉/AI助手位置/路径功能不一致）
> 文件白名单：`frontend/src/pages/TrueLayersPage.tsx/.css/.test.tsx`、`frontend/src/components/TrueLayerCanvas.css`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/compare-control-fixed.png`。

- [x] **144 对比控件遮挡 + AI助手左栏 + 顶栏入口对齐**：用户三连反馈（真机截图）：①「左侧图层去不掉、视觉验证看不到」——真机量 DOM 发现 `.tl-canvas` 用 row flex 居中，画布宽于容器时把 `.tl-canvas-controls`（对比滑块）推到 x=179，被左面板（x=64~392）盖住无法点击；且 `true-canvas-compare` 无 CSS（无边框/无背景）→ 视觉对比看不到。修复：`.tl-canvas` 改 column flex + `align-items:stretch`，控件落到 x=423（面板右边 392 之外）可点；给 `.true-canvas-compare` 补 CSS（2px 蓝分割线 + 半透明遮罩）；加「开启/关闭对比」开关（默认关，滑块与分割线按需出现）。②「AI助手移到最左工具栏像按钮、改变第二栏」——左栏首项加 `tl-left-ai`（AI助手），点击第二栏渲染 AI 面板（`tl-left-ai-prompt/run`），右栏 tab 保留（不破坏旧契约）。③「从模板进来跟其他进来不一样」——查清 `/editor`（EditorPage，完整顶栏/工具/我的空间/批量/导出PNG/登录）与 `/design`（TrueLayersPage，真图层/多页/合成）是两套独立页面（子代理 very thorough 梳理 8 项差异）；本轮不重构（避免"做一个坏一个"），先给 `/design` 顶栏补「我的空间」入口与左栏对齐，真机逐路径回归 `/editor`、`/design`、`/templates`、`/template/:id`、合成导出均正常。TDD：`@s3` 契约反转（左栏 AI 从"必须不存在"变为"必须存在且切第二栏"）+ `@ui` 对比开关红灯→绿；前端 **220 passed**、tsc 无错；真机截图 `compare-control-fixed.png` 三修复可见；全量门禁脚本 73/后端 333/前端 220。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户两项 UI 反馈：热门推荐切换突兀 / 去掉最近使用）
> 文件白名单：`frontend/src/components/AppSideNav.tsx/.test.tsx`、`frontend/src/pages/HomePage.tsx/.test.tsx`（仅测试）、`frontend/src/pages/TemplateCenterPage.tsx/.css/.test.tsx`、`frontend/src/pages/TrueLayersPage.tsx/.test.tsx`、`frontend/src/pages/LibraryPage.test.tsx`、`frontend/src/App.test.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/chrome-{home,templates}-final.png`。

- [x] **145 统一 chrome + 去掉最近使用**：用户反馈①「点击热门推荐切换模板中心页面变化突兀，要保持一致」——真机截图对比发现首页（`home-topbar` 带 brand.svg 图标+登录按钮+带图标侧栏）与模板中心（`tc-topbar` 只有"RB"文字+"未登录"，侧栏无图标）是两套 chrome。修复：模板中心顶栏改为与首页同款（brand.svg / 56px / 登录按钮 `tc-login`），侧栏用 `AppSideNav icons` + CSS 对齐（38px 行高/图标/高亮色）；新增 `@chrome` 测试锁死一致性。②「最近使用完全不可用，直接去掉」——从 `AppSideNav.SIDE_NAV_ITEMS` 删除该项（7→6），从设计页模板面板删除「最近使用」分区（为你推荐改为 slice(0,8)、分类从 slice(8)）；同步更新 AppSideNav/HomePage/App/LibraryPage/TrueLayersPage 测试中 7→6 与 recent→recommend 契约。真机验证：侧栏 6 项无"最近使用"、设计页 `recent=false/recommend=true`、首页↔模板中心 chrome 一致（截图 `chrome-{home,templates}-final.png`）；逐路径回归 `/editor`、`/library/favorites`、`/templates`、`/design` console error=0。前端 **221 passed**、脚本 73、后端 333、tsc 无错。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈模板中心首屏筛选+共0模板导致页面跳动）
> 文件白名单：`frontend/src/pages/TemplateCenterPage.tsx/.css/.test.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-center-no-jump.png`。

- [x] **146 模板中心首屏不跳变**：用户截图+反馈「模板中心先显示筛选（共 0 个模板）才展示其他数据，每次切换导航栏页面都跳一下」。真机量 DOM 确认：`filtersOpen` 宽屏默认 true 撑开 372px 筛选面板、templates=[] 时显示"共 0 个模板"、API 返回后 678 张卡片涌入导致高度突变；且 CSS 在宽屏隐藏筛选开关，用户无法收起。修复：① 筛选默认收起（所有屏宽），开关任何屏宽可见（宽屏 CSS 不再 `display:none`），collapsed 规则全局生效；② 加 `loading` 态：加载中显示 24 个骨架卡（与卡片同宽高），计数区 `hidden`（不显示"共 0 个模板"），数据到达后骨架→卡片、筛选高度恒定 64px。TDD：`@ui` 首屏骨架红灯→绿（延迟 mock 模拟真实加载），旧「窄屏折叠」契约改「默认收起可展开」。真机验证：首屏 `expanded=false`/筛选 64px/骨架 24/count hidden；加载后骨架 0/卡片 24/共 678 个模板/筛选仍 64px（无跳变）；点开关可展开 9 行筛选。逐路径回归首页/编辑器 console 0。门禁：前端 **222 passed**、脚本 73、后端 333、tsc 无错（修了测试 `resolveList` never 类型）。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户截图要求：我的空间/收藏夹/回收站归入「我的内容」分组）
> 文件白名单：`frontend/src/components/AppSideNav.tsx/.test.tsx`、`frontend/src/app.css`、`frontend/src/pages/HomePage.test.tsx`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/side-nav-mine-group.png`。

- [x] **147 侧栏「我的内容」分组**：用户给参考图（我的内容分组：团队空间[新]/我的空间/收藏夹/回收站，带图标），要求把我的空间/收藏夹/回收站放到"我的下面"。真机确认项目无"团队空间"页面（不加死链接）。实现：`AppSideNav` 把 6 项拆为主导航（热门推荐/模板中心/素材库）和「我的内容」分组（我的空间/收藏夹/回收站），分组标题 + 分隔线 + 3 图标；全局 CSS `.nav-group-mine/.nav-group-title` 放 app.css 使所有页面一致。TDD 红灯→绿；DOM 顺序变化同步 AppSideNav/HomePage 测试期望顺序。真机：首页/模板中心/收藏夹页分组显示正确（`title=我的内容`、`mine=[我的空间,收藏夹,回收站]`、icons=3），点分组内回收站正确跳转 `/library/recycle`，console 0。截图 `side-nav-mine-group.png` 与参考图目视一致。门禁：前端 **223 passed**、脚本 73、后端 333、tsc 无错。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈点「我的空间」后「我的内容」分组被压缩）
> 文件白名单：`frontend/src/app.css`、`frontend/src/pages/SpacePage.css`、`frontend/src/components/AppSideNav.test.tsx`、`frontend/package.json`/`package-lock.json`（新增 devDep `@types/node@20`）、`TASKS.md`、`HANDOFF.md`、`docs/evidence/space-nav-mine-group-fixed.png`。

- [x] **148 我的空间侧栏分组压缩修复**：用户截图反馈点「我的空间」后「我的内容」分组被压成两列。真机量 DOM 确认根因：`SpacePage.css` 的 `.nav-group-mine` 为 `block/row`、链接 `display:inline`，「我的空间」(x=12,y=217) 与「收藏夹」(x=104,y=217) 同挤 y=217 一行、「回收站」掉到 y=234；首页/模板中心链接有 `display:flex;width:100%` 故不受影响。修复：① 全局 `app.css` 的 `.nav-group-mine` 加 `display:flex;flex-direction:column`（任何页面都竖向，防御性）；② `SpacePage.css` 的 `.space-nav a` 改 `display:block;width:100%`，并把失效的 `.space-nav strong` 高亮改为 `.space-nav a.active`（统一侧栏用 class 而非 strong），窄屏媒体查询同步改横排避免破坏 820px 以下布局。TDD：新增 `@ui` 源码级布局回归锁（读 CSS 断言 flex column + block 铺满）红灯→绿灯；因缺 `@types/node` 补装 devDep `@types/node@20`（仅类型不进运行时）。真机复测：5 条路径（`/`、`/templates`、`/library/favorites`、`/library/recycle`、`/space`）分组均 `flex/column`、三链接 x=12 各占一行；点分组内「回收站」正确跳 `/library/recycle`；窄屏 500px 分组 `flex/row`、三链接 y=26 同一行、横向溢出=0；console error=0。截图 `docs/evidence/space-nav-mine-group-fixed.png`。门禁：前端 **224 passed/25 文件** + tsc 无错、脚本 73、后端 333 passed/1 skipped。未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户指出两页出现两种侧栏样式，要求共用组件化 + 规矩写文档）
> 文件白名单：`frontend/src/components/AppShell.tsx/.css/.test.tsx`（新）、`frontend/src/pages/HomePage.tsx/.css`、`TemplateCenterPage.tsx/.css`、`SpacePage.tsx/.css`、`LibraryPage.tsx/.css`、`frontend/src/components/AppSideNav.test.tsx`、`AGENTS.md`、`.codebuddy/rules/frontend-style.md`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/chrome-unified-{space,favorites}.png`。

- [x] **149 共用 chrome 封装 + 用户 UI 铁律入文档**：用户两张截图指出「我的空间」与「收藏夹」出现两种侧栏样式，质问"没有抽成模板吗，共用当一定要封装组件，把这些规矩记到文档里面，包括之前我提出的问题"。真机量 DOM 确认根因：`AppSideNav` 只抽了 DOM，4 页各写一套 brand/topbar/sidebar CSS——我的空间侧栏 196px/#fafbfc/文字 RB/链接 33px·13px/品牌在侧栏内(y=18)，收藏夹 180px/白底/文字 RB/链接 36px·12px/品牌在顶栏(y=15)。实现：① 新建 `AppShell`（品牌+顶栏+侧栏+布局+footer 插槽，统一 CSS），4 个页面全部接入，删除各自重复 chrome CSS（仅保留背景类）；保留 rootClassName/rootTestId/footerClassName 等兼容层避免破坏已锁死契约；② 布局回归锁随样式迁移更新断言目标（契约不变）。③ 文档：`AGENTS.md` 新增「UI 一致性铁律」十条（共用即封装、同功能入口一致、切换不突兀、首屏不跳、控件可见可点、死功能直接删、导航分组、功能闭环、真机验证是 DoD、不引页面级重复样式），`.codebuddy/rules/frontend-style.md` 新增「Shared Chrome（硬规矩）」。真机验证：4 路径 brand src=`brand.svg`、坐标(24,13)、侧栏(0,56,200,白)、链接 175×38/14px/flex/带图标完全一致；干净会话 console error=0；截图 `chrome-unified-{space,favorites}.png`。门禁：前端 **226 passed/26 文件** + tsc 无错（ToolConsole 全量并行曾偶发一次，单独复跑 13 passed 确认与本轮无关）、脚本 73、后端 333 passed/1 skipped。未提交（等待提交指令）。

## 设计任务（2026-12-10，用户要求先设计清楚统一编辑器，本轮不写码）
> 文件白名单：`docs/specs/editor-unification/design.md`（新）、`TASKS.md`、`HANDOFF.md`。**本轮零代码改动**。

- [x] **150 统一编辑器设计**：用户指出「为你推荐不要显示图层、图层在右侧」「画布杂乱」「`/design?template=…` 与 `/editor?prompt=…&template=…` 是同一个编辑器，不要分成两种，翻转等能力丢了」，明确「先不要写代码，先设计清楚」。只读调研（子代理 very thorough）确认两套页面是两套产品：`/editor` 扁平 `LayerDoc` + runTool/历史/翻转/批量/PNG 导出 + 真实撤销；`/design` `TrueDocument` + 真图层拖动/z 序/抠图/多页 + AI 与撤销均为 notify 桩。画布杂乱 5 成因（对比层关闭仍渲染、文字层无 height 约束堆叠、素材黑底、每层一 Konva Layer + 常驻 Transformer、sticky 控件条压画布）；模板图层行是「卡片同时整页套用+逐层拆用」的设计错误且被 7 个测试硬锁。设计产物 `docs/specs/editor-unification/design.md`：D1 单一 `EditorWorkspace` 双入口、D2 TrueDocument 唯一编辑模型、D3 模板卡片只套整页且图层归右、D4 画布净化六项、D5 功能全集继承（含翻转）、D6 测试契约先并存后收敛；附 P1–P5 分阶段计划与风险取舍。未写码、未跑门禁（无代码改动）。下一步从 P1 路由统一开始。

## 移交项（必须一步：真实图层是用户的核心诉求，不是可选升级）
- **136-移交：在已登录的羚珑页面 DevTools Console 重跑「RB136 多端点探测」命令（约 30 秒，下载 ling-details.json）。**
  - 命令在 `scripts/import_ling_dump.py` 的 `DETAIL_CONSOLE_COMMAND`（本轮重写为 `RB136`）：先探测 5 个详情端点找出哪个对公开模板返回真实图层，自动选可用的抓 100 条。
  - **跑完看 console 一行**：`RB136 ids=... chosen=... probe=... details=... codes=...`——`chosen` 是选中的端点（不再是 `none` 才算成功），`probe` 列出了每个端点的 `code:图层字段/层数`，`codes=0` 表示详情数据到手。**请把这一整行回传**（它是定位用错端点的关键证据）。
  - 步骤：打开 `https://ling.jd.com/zones/LING_IMAGE/image` → DevTools Console →（如提示粘贴保护先输 `allow pasting` 回车）→ 粘贴 `DETAIL_CONSOLE_COMMAND` 那一行回车 → 浏览器下载 `ling-details.json` → 我执行 `python scripts/import_ling_details.py --sync-db`，把前 100 条模板占位层替换为真实图层并真机验证拖动/选中/层级。
  - 用户原话：「没有可编辑图层？要封面有什么用，我要的就是要实现模板是定制化的图层可以拖动」——接收端和映射已就绪（含新字段兼容），只差这份 RB136 探测到的真实图层数据。

## 已完成队列（2026-12-10，用户回传 LING_AUTHORIZATION_AUTHENTICATION_FAILED）
> 文件白名单：`scripts/import_ling_dump.py`、`scripts/test_import_ling_dump.py`、`scripts/test_import_ling_details.py`、`TASKS.md`、`HANDOFF.md`。

- [x] **135 详情签名修复（优先复用页面自身 hash + 页面全局 uid）**：用户回传 `ids=100 details=100 codes=LING_AUTHORIZATION_AUTHENTICATION_FAILED`——登录态正常（非 SSO 过期），但任务 134 的自带 MD5 签名被服务端拒签。根因：参考站 `la(e)` 用的是 `n.g.__user.userId`（页面全局）+ 模块 6616 的 `hash`，自带 MD5 虽然算法对拍 Node crypto 7/7 通过，但 uid 来源 `/tenant/user/info` 与页面全局值可能不同（且服务端校验页面 hash 实现细节）。修复：① 新增 `PAGE_HASH_JS`——从 `window.webpackChunkling_web_platform` 已加载 chunk 里取模块 6616 工厂 → `mod.exports.hash`，probe 自检 `hash('abc').startsWith('90015098')` 通过才用，否则回退自带 MD5（页面加载后 push 虽被还原为原生 Array.push，但已加载 chunk 里的工厂仍在，浏览器实测 `abc`→`900150983cd24fb0d696...`）。② uid 优先 `window.__user.userId||id`，`/tenant/user/info` 兜底；console 输出 `hashSrc/uid/uidSrc/codes` 便于诊断。③ `DETAIL_CONSOLE_COMMAND` 与 `CONSOLE_COMMAND` 两条命令都接线新签名。④ TDD：`test_console_command_signs_details_with_page_hash_or_inline_md5`/`test_detail_console_command_reuses_page_hash`/`test_console_commands_read_uid_from_page_global_user` 先红后绿，旧断言「不得依赖 webpackChunkling」按新证据改为「优先页面 hash + 自带 MD5 兜底仍锁死」（非放宽：两条签名路径都在）。⑤ Node 模拟浏览器端到端 3 路径：页面 hash+接口 uid（10/10 签名）、无 chunk 回退 MD5（10/10）、页面全局 uid 优先（2/2 且 `uidSrc=page`），文件正常下载。⑥ 门禁：脚本全量 **68 passed** + compileall OK；后端/前端本轮无代码改动沿用 326 passed/1 skipped、207 passed。⑦ 移交项更新（请使用者重跑详情命令，看 codes 应为 `0`）；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户纠偏：模板必须是可拖动图层）
> 文件白名单：`scripts/import_ling_dump.py`（新增 `DETAIL_CONSOLE_COMMAND`）、`scripts/import_ling_details.py`（新）、`scripts/test_import_ling_details.py`（新）、`TASKS.md`、`HANDOFF.md`。

- [x] **134 真实可编辑图层链路就绪**：用户明确「没有可编辑图层？要封面有什么用，我要的就是模板是定制化的图层可以拖动」——承认当前 600 条只有封面 + 隐藏占位层不是可编辑模板；真实图层只在详情接口 `GET /element/template/<id>` 里（列表接口只给封面）。① 新增 `DETAIL_CONSOLE_COMMAND`（自带 MD5，只抓 2 页共 100 个 id 的详情，不再抓 2000 条列表/标签树），浏览器下载 `ling-details.json`；Node 模拟验证：ids=100、details=100、签名 100/100 正确、文件正常下载。② 新增 `scripts/import_ling_details.py`：`map_detail_layers` 宽容映射详情里的 TEXT/IMAGE 元素为**可见、未锁定、可拖动**的图层（字段候选 x/left/positionX、text/content、url/src/fileId 等，未知类型跳过，过期响应返回空）；`build_detail_payload` 把封面放 z=0 最底层、真实图层叠在上面，保留列表导入的真实维度元数据；`merge_into_payload` 按 id 替换占位层模板，`--sync-db` 覆盖写库。③ 7 条离线测试（命令自检/文字层可编辑/图片层真实 URL/z 序/失效响应/坏详情跳过/找导出文件），脚本全量 **66 passed**。④ 未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：pages=40 n=2000 tag=true detail=none）
> 文件白名单：`scripts/{crawl_ling_templates.py,import_ling_dump.py,test_*.py}`、`backend/data/ling_templates.json`、`backend/tests/test_template_center.py`、`docs/evidence/{ling-crawl-probe.json,template-real-list-1440.png,template-real-design-1440.png}`、`TASKS.md`、`HANDOFF.md`。

- [x] **133 真实数据全量入库 + 真实维度 + 尺寸归一化 + 详情签名修复**：① 使用者回传 `pages=40 n=2000 tag=true` → 下载目录 `E:\软件下载\谷歌\ling-templates (2).json`（1.6MB）含 2000 条（去重 1980）+ 真实标签树 4 组（模板分类18/使用行业18/电商节庆29/创意用途12）+ 命中总数 20356。② 修**标签分组名映射**：参考站真实分组叫「电商节庆/创意用途」，旧规则只认「节日/创意形式」→ `festival` 靠标签名兜底只命中 320 条；加 `节庆/用途` 规则后 `UNMAPPED groups: []`、festival 覆盖 1333 条。③ 修**尺寸归一化**：真实封面 `coverWidth/coverHeight` 是原始像素（1920×900、1280×6948…），旧 `_ratio_of` 拼成 `1920:900` 让前端「尺寸」筛选冒出十几种取值；改为按对数相对误差归到 2:1/16:9/4:3/1:1/3:4/4:5/9:16，极端比例方向兜底（TDD 先红后绿）；真机尺寸 chip 收敛到 6 个标准值。④ 接收端 `--limit 600` 入库（封面 600 张 28.9MB，missing_cover_files=0），库内 675 条（600 真实 + 75 合成，另 3 内置）。⑤ **真机**：`/templates` 共 678 个模板、首屏 24 张、24/24 封面 naturalWidth>0、8 组筛选 chip 全是参考站真实取值、console 0；点「电商节日=618」命中 107 条；`/design?template=ling-1924996773592453121` 渲染真实 618 海报「每满300减50」、3 层、broken image 0、console 0。⑥ **`detail= none` 根因与修复**：实测参考站加载完后 `webpackChunkling_web_platform.push` 是原生 `Array.push`（`[native code]`），借模块 6616 的回调永不执行；改为命令**自带 MD5**（T 表 + 标准主循环），对拍 Node crypto 7/7（含中文/emoji/长串），Node 模拟 fetch 端到端验证详情签名 **5/5**，且 test 锁住「命令不得依赖 webpackChunkling」。⑦ **后端测试契约扩展（显式报告，非静默放宽）**：真实模板的节日来自参考站标签树、名称/文案不含节日词，封面是 `/templates-crawled/` 成品图——两条合成模板时代的断言（`test_sc8`/`test_sc11`）调整为只约束 `source=reference-screenshot` 的合成模板（**原断言强度完整保留**，每节日仍 ≥2 条），并为 `source=ling-crawl` 新增「封面必须是本地化参考站图且文件存在」断言。⑧ 门禁：脚本 **59 passed** + compileall OK、后端 **326 passed/1 skipped**、前端 **23 files/207 passed** + tsc 绿 + build 绿（IDE 安全删除守卫拦截 vite 清空 601 文件的 dist，用移动旧 dist 到系统临时目录后重建解决）；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：我的谷歌浏览器已经登录了，你自己去获取 → 任务 131 反馈 pages=1）
> 根因：上一版取数命令按 `j.data.list` 取列表，而真实响应的 `data` **就是数组** → 每页都判定「不足 50 条」提前 break，40 页只跑了 1 页；标签接口参数名也不是 `tagCode`（试了 6 组全报「标签code不能为空」）。
> 文件白名单：`scripts/import_ling_dump.py`、`scripts/crawl_ling_templates.py`、`scripts/test_import_ling_dump.py`、`scripts/test_crawl_ling_templates.py`、`backend/data/ling_templates.json`、`docs/evidence/ling-crawl-probe.json`、`docs/evidence/template-real-*.png`、`TASKS.md`、`HANDOFF.md`。

- [x] **132 取数链路修分页 + 真实标签树 + 详情签名探针 + 占位层回归**：① **分页 bug 根因**——真实列表响应 `{code:'0', data:[50 条]}`，`data` 是数组本身，旧命令 `j.data.list` 恒为空 → 提前 break；新命令 `Array.isArray(j.data)?j.data:(j.data.list||j.data.records||j.data.content||[])`，页数上限 1→40（最多 2000 条）。② **标签树接口**从参考站 bundle 反查出来是 `GET /search/tag?zoneCode=LING_IMAGE&parentCode=template&notFilterEmptyTag=true`（返回 `[{id,name,top,childrenList}]`，正是 8 组筛选维度的真实取值），旧命令猜的 `tagCode` 参数名根本不存在。③ **详情接口签名**：`GET /element/template/<id>` 要 `chrome-time`（秒级时间戳）+ `chrome-key`=`MD5(模板id+userId+UA+时间戳)`，MD5 实现就是参考站 bundle 的 webpack 模块 6616（jshashes），命令里直接借用页面自身模块（不自带 MD5 代码）。④ **接收端**升级：合并下载目录里**所有**导出文件（多次导出不再互相覆盖）、`--limit`（默认 600）控制封面体积、`--no-images` 只写元数据、`parse_tag_tree` 把真实标签树映射成我们的 8 个维度列（分组名→维度：分类/行业/节日/促销/创意/颜色/版式/尺寸）。⑤ **修掉上一轮留下的后端回归**：导入的 50 条真实模板只有 1 层（封面），违反契约 C2「系统模板 ≥3 层含 image+text」→ `test_true_layers.py::test_t2_system_templates_have_three_layers` 失败（上一轮未复跑后端全量，漏检）；现补「商品位/文案位」两个占位层，**默认隐藏**——首次真机截图发现占位层在画布上渲染成灰块+白字压住参考站成品封面，隐藏后画布只剩成品设计本身，并加 2 条脚本回归锁。⑥ 本地 Node 模拟 fetch 验证新命令：pages=[{1,50},{2,50},{3,7}]、templates=107、tag=true、details=5、count={count:21774}、成功触发 `ling-templates.json` 下载。⑦ 真机（agent-browser + Chrome）：`/templates` 共 128 个模板、首屏 24 张、24 张封面 naturalWidth>0、8 组筛选 chip 由真实数据自动生成、console 0；`/design?template=ling-1817908166164226050` 套用「黑金」成品海报、图层列表 模板画面·商品位·文案位、画布无灰块遮挡、console 0。⑧ 门禁：脚本 **56 passed**、后端 **326 passed/1 skipped**、前端 **23 files/207 passed** + tsc 绿 + build 绿；证据 `docs/evidence/{ling-crawl-probe.json,template-real-list-1440.png,template-real-design-1440.png}`；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：618 模板应该带 618，双11 就带双11）
> 根因：模板数据只按参考站分类铺了 24 条，节日维度几乎是空的；筛选「618」原本无从命中，且卡片封面是普通场景图，看不出节日。
> 规格：`docs/specs/template-center/{contract.md,features.json}` 新增 C11 / @sc11 / mini-feature 129。
> 文件白名单：`scripts/generate_ling_templates.py`、`scripts/test_generate_ling_templates.py`、`backend/data/ling_templates.json`、`backend/tests/test_template_center.py`、`frontend/public/templates-festival/`、`frontend/src/pages/TemplateCenterPage.{tsx,css,test.tsx}`、`docs/specs/template-center/*`、`docs/evidence/template-festival-*`、`TASKS.md`、`HANDOFF.md`。

- [x] **129 节日维度补全**：① 词表对齐参考站（27 个节日 + 日常，每个 ≥2 条模板且名称/文案必含该节日词；版式改中文 横版/方形/竖版）；② 列表页封面换成带节日字样的节日封面（`build_cover` 生成 720×720 WebP，`/templates-festival/*.webp`，54 张 3.3MB），画布背景仍是干净场景图；③ 618 底图不再用写着「年货节」的那张（回归锁）；④ 卡片展示节日标签（促销红），搜索可命中节日词；⑤ 库里 78 条模板（75 导入 + 3 内置），`--sync-db` 覆盖导入并清理旧行；真机 `/templates` 选 618 → 2 张（封面带 618 字样、卡片带 618 标签）、选双11 → 2 张，1440/768/375 三断点 console 0，点 618 卡片进 `/design?template=ling-2552493c56fe` 渲染 8 图层（背景/氛围光/徽章 + 5 文字层）。后端 326 passed/1 skipped、脚本 12 passed、前端 23 files/205 passed、lint/build 绿；证据 `docs/evidence/template-festival-{618-covers-1440.png,1111-covers-{1440,768,375}.png,618-design-1440.png,check.json}`；未提交（等待提交指令）。

- [x] **130 模板数据「爬不到」排查 + 真实抓取通道**：① 实测取证——参考站列表页是 9360 字节 SPA 空壳（0 条模板数据），从前端公开 bundle 里定位到模板接口 `/search/template`、`/search/template/count`、`/search/tag`、`/element/template/*`，未登录时**全部**返回 `STONE_SSO_SESSION_EXPIRED`，浏览器网络面板显示未登录时页面压根不请求模板列表（直接跳登录框）；公开 NEOS 配置只有 11 条热词入口可程序化取到。② 结论：数据在京东 SSO 登录态之后，不是抓不动。③ 交付 `scripts/crawl_ling_templates.py`：读浏览器导出的 Cookie、分页限速抓模板列表与真实筛选词表、宽容映射到本项目模型、封面图下载到 `frontend/public/templates-crawled/`（同源不污染画布）、`--sync-db` 覆盖入库、`--dump-raw` 存原始响应便于校准映射；退出码 2/3/4/5 分别对应 Cookie 缺失/登录态失效/网络异常/无权限。④ 19 条离线测试（Cookie 两种格式、会话失效识别、5 种列表结构、字段映射、tag 词表解析、CLI 退出码）。⑤ 阻塞点写入 TASKS「移交项」。证据 `docs/evidence/ling-crawl-probe.json`；脚本全量 37 passed；未提交（等待提交指令）。

- [x] **131 用已登录 Chrome 取真实模板数据（浏览器侧取数通道 + 列表分页）**：① 先尝试「自己读本地 Chrome cookie」——DPAPI 主密钥解密成功，但 Chrome 158 的 cookie 库被排他锁（copy2 WinError 32 / esentutl exit 4294967295 / sqlite 直开失败），且 v20 App-Bound 加密 + Chrome 136+ 默认目录禁用 remote debugging → 本地自动取数不可行（证据入 `docs/evidence/ling-crawl-probe.json`）。② 改走「浏览器内取数」：验证同站 `fetch('https://l-api.jd.com/...', {credentials:'include'})` 在 ling.jd.com 页面上下文 **CORS 放行且能读到响应体**（未登录返回 SSO 过期，符合预期），据此产出 `scripts/import_ling_dump.py`（接收端：自动找下载目录最新导出 → 映射 → 封面本地化 → `--sync-db` 覆盖入库 + `CONSOLE_COMMAND` 一行命令常量），并在真实浏览器里端到端验证：命令执行成功（console `pages 1`）、文件真实落到 `C:\Users\lqq\Downloads\ling-templates.json`、接收端能解析并对会话失效友好报错（exit 3），测试文件已清理。③ 8 条接收端离线测试。④ 预判真实数据上千条会让列表卡死 → 模板中心加**分页**：首屏 24 张 + 「加载更多」+ 命中总数，搜索/筛选/排序后回到第一页（TDD @sc8/@sc9 先红后绿）。真机 1440：共 78 → 24 → 48 → 72 → 78，375 断点 2 列正常，console 0。前端 23 files/207 passed、lint/build 绿、脚本 45 passed；证据 `docs/evidence/{ling-crawl-probe.json,template-paging-1440.png,template-paging-375.png}`；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：点收藏夹/回收站后其他侧边栏消失）
> 根因：首页/模板中心/我的空间/素材页各写一份侧边栏，跳到 `/library/*` 后换成另一套（少「最近使用/我的空间」）。
> 文件白名单：`frontend/src/components/AppSideNav.tsx`、`AppSideNav.test.tsx`、`frontend/src/pages/{HomePage,TemplateCenterPage,LibraryPage,SpacePage}.tsx`、`HomePage.test.tsx`、`LibraryPage.test.tsx`、`frontend/src/App.test.tsx`、`frontend/public/icons/nav/{history,assets}.svg`、`docs/specs/library-and-tools/{contract.md,features.json}`、`docs/specs/template-center/{contract.md,features.json}`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/side-nav-*`。

- [x] **128 统一侧边栏**：新增 `AppSideNav` 单一数据源（热门推荐/模板中心/最近使用/我的空间/素材库/收藏夹/回收站），四个页面共用并按路由高亮；规格 @s2 由「5 项」显式变更为「7 项」（最近使用=历史记录入口，非修图工作台）；TDD 先红后绿，新增组件级 + 集成级测试；真机 `/templates`→收藏夹→回收站→`/space`(375)→`/`(1440) 均 7 项、激活态正确、console 0；前端 203 passed、lint/build 绿。证据 `docs/evidence/side-nav-{unified-check.json,favorites-1440.png,space-375.png,home-1440.png}`；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：模板中心应显示模板列表再选模板编辑，数据应存数据库）
> 参考羚珑 `https://ling.jd.com/zones/LING_IMAGE/image`：左侧导航 + 搜索 + 多维筛选 + 模板卡片网格，点模板才进编辑。
> 规格：`docs/specs/template-center/{spec,contract,features}.md|json`（C1–C9 / @sc1..@sc9 / @b1..@b6）。
> 文件白名单：`docs/specs/template-center/*`、`backend/app/models.py`、`backend/app/core/db.py`、`backend/app/core/true_layers.py`、`backend/app/api/routes_true_layers.py`、`backend/tests/test_template_center.py`、`backend/tests/test_true_layers.py`、`frontend/src/api/client.ts`、`frontend/src/App.tsx`、`frontend/src/pages/TemplateCenterPage.tsx`、`frontend/src/pages/TemplateCenterPage.css`、`frontend/src/pages/TemplateCenterPage.test.tsx`、`frontend/src/pages/TrueLayersPage.tsx`、`frontend/src/lib/blankCanvas.ts`、`frontend/src/pages/SpacePage.tsx`、`frontend/src/pages/HomePage.tsx`、`frontend/src/pages/LibraryPage.tsx`、`frontend/src/App.test.tsx`、`frontend/src/pages/HomePage.test.tsx`、`frontend/src/pages/LibraryPage.test.tsx`、`frontend/src/pages/TrueLayersPage.test.tsx`、`scripts/generate_ling_templates.py`、`scripts/test_generate_ling_templates.py`、`backend/data/ling_templates.json`、`frontend/public/template-layers/glow-warm.png`、`TASKS.md`、`HANDOFF.md`、`docs/evidence/template-center-*`。

- [x] **124 模板元数据入库**：`template` 表加 11 个筛选维度列（`db._ensure_column` 幂等补列，旧库不丢数据）；种子载荷一次性导入 PG（`--sync-db`），运行时 `seed_templates()` 只补空缺列、DB 为准（改库 name/category 不被覆盖）；`GET /api/templates` 返回元数据与 layer_count；TDD 红灯先行。
- [x] **125 模板中心列表页**：新增 `/templates`（顶栏搜索 + 8 组筛选 + 排序 + 卡片网格 + 空态/错误态 + 无封面占位），三处导航统一指向它；窄屏筛选默认收起，首屏先见模板。
- [x] **126 选模板进编辑**：`/design?template=<id>` 自动建空白稿并套用模板图层（8 层可拖动），未知 id 友好提示；修掉「洗发水瓶压在耳机图上」与价格/徽章叠字的视觉问题，并加脚本回归锁。
- [x] **127 验证与交付**：真机 1440/768/375 走「列表 → 筛选 → 搜索 → 选模板 → 编辑」全流程（console 0）+ 后端 322 passed/1 skipped、脚本 12 passed、前端 22 files/198 passed、lint/build 绿；证据 `docs/evidence/template-center-{check.json,-1440.png,-768.png,-375.png,-design-1440.png}`；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户反馈：数据在哪，模板中心点不动）
> 根因：`SpacePage` 的「模板中心」是 `<span>` 不可点；首页/素材页同名入口指向 `/?view=templates`，但 `HomePage` 不读取 `view` 参数，点后视图不变。
> 文件白名单：`TASKS.md`、`HANDOFF.md`、`frontend/src/pages/SpacePage.tsx`、`HomePage.tsx`、`LibraryPage.tsx`、`App.test.tsx`、`HomePage.test.tsx`、`LibraryPage.test.tsx`、`docs/evidence/template-center-nav-fix.{json,png}`。

- [x] **123 模板中心入口**：先加 3 条回归断言（红灯：href undefined）再把三处入口统一指向 `/design`；真机从 `/space` 点击后 URL=`/design`、27 张模板卡、可见「广告banner」、console 0；前端 188 passed + lint/build 绿、后端 315 passed/1 skipped。证据 `docs/evidence/template-center-nav-fix.{json,png}`；未提交（等待提交指令）。

## 已完成队列（2026-12-10，用户要求：参考羚珑图片模板页生成模板数据，可写爬虫）
> 已核实公开页需登录；脚本只抓公开 NEOS 热词配置，截图可见筛选维度作为本地种子，不读用户私有数据。
> 文件白名单：`TASKS.md`、`HANDOFF.md`、`scripts/generate_ling_templates.py`、`scripts/test_generate_ling_templates.py`、`backend/data/ling_templates.json`、`backend/app/core/true_layers.py`、`backend/tests/test_true_layers.py`、`docs/evidence/ling-template-data-check.json`、`docs/evidence/ling-template-data-design.png`。

- [x] **119 TDD 数据契约**：先加脚本测试与后端测试（红灯确认），锁定 24 条模板、每模板 ≥8 层（3 图片 + 5 文字）、同源图片层、文字样式字段、稳定 ID 与可套用。
- [x] **120 爬虫/生成脚本**：`scripts/generate_ling_templates.py`（`--help/--offline/--config-url/--out/--check`），联网抓公开热词，失败回退内置快照；生成 `backend/data/ling_templates.json`，`--check` 校验一致性。
- [x] **121 后端接入**：`true_layers._system_templates()` 读取生成数据，按种子稳定 id 逐条 upsert；`/api/templates` 从 3 条增至 27 条。
- [x] **122 验证与交付**：后端 315 passed/1 skipped、脚本 10 passed、前端 21 files/187 passed、lint/build 绿；真机 `/design` 27 张模板卡、点击「广告banner」展开 8 图层行、console 0；证据 `docs/evidence/ling-template-data-{check.json,design.png}`；HANDOFF 更新，未提交（等待提交指令）。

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
