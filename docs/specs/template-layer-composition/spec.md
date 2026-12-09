# template-layer-composition — 模板分层图片与图层拖拽组合

## 目标
在 `/design` 真图层编辑器里，把左侧导航对齐用户截图（模板 / 文字 / 素材 / 工具[AI badge] / 团队 / 我的），并把「模板」实现为**预先分好图层的图片组合**：模板展开后每一层是独立卡片，可拖到画布任意位置或点击加入，与现有图层一起组合；不替换整页。

## 背景与依据
- 用户截图：竖向 6 项导航，`工具` 带 AI 徽标；用户原话「像这样增加一个文字，素材，模板，模板的概念是他是分好图层的图片，在这个画图上可以拖拽不同的图层进行组合」。
- `docs/specs/editor-layout-redesign/research.md:19` 已记录羚珑左栏为「模板/文字/素材/团队/我的」分类。
- `docs/specs/true-layers/spec.md` 定义 Page/Layer/Asset/Template：素材=最小单图层，模板=预置层组；团队明确不做（占位）。
- 现状：`frontend/src/pages/TrueLayersPage.tsx` 左栏为 4 项（模板/素材/文字/抠图），`listTemplates()` 结果被丢弃 `pages`（第 42 行），模板点击走 `applyTemplate` 整页替换；画布 `TrueLayerCanvas` 只有 Konva 内部拖动写回，没有 HTML5 外部拖入。

## 假设（已按全自治规程文档化，不在对话等待确认）
1. 目标页是 `/design`（真图层编辑器）：它已有左栏与图层模型；`/editor` 是工具结果编辑器，本轮不改。
2. 后端已有 `GET /api/templates`（返回含 `pages`）与 `POST /api/templates`（按当前页创建模板）；拖动单图层复用 `POST /api/layers/add`，**不新增后端端点**。
3. 内置系统模板含文字层与 `src=null` 的图片占位层；要让模板图片层成为「真实图片」，用户可用「保存当前页为模板」把自己上传的图片层保存为个人模板，再拖出组合。

## 成功标准
1. @n1 左栏 6 项：模板/文字/素材/工具（AI 徽标）/团队/我的；既有 `tl-left-templates|assets|text|matting` 与 `.tl-left-icon` 兼容不破。
2. @n2 模板卡选中后展开其独立图层行；每行 `draggable` 且可点击添加；「套用整个模板」仍是一键整页替换。
3. @n3 从模板图层行拖到画布，按 zoom 与真实 `getBoundingClientRect` 换算页面坐标，`addLayer` 收到正确的 `x/y/type/name`，画布 `data-layer-count` +1，原图层全部保留。
4. @n4 「我的」可把当前页保存为模板（复用 `POST /api/templates`），保存后模板列表出现该模板；「团队」为诚实占位。
5. @n5 全量 vitest + lint/build 绿；真机 1440/768/375 三断点无横向溢出、图标加载、选中态蓝色、console 0；截图与用户截图并排目视核对。
6. @n6 judge 对照 contract 评审 0 blocker；无删测试/放宽断言；无临时脚本残留。

## 设计说明
- **模式：Adapter（HTML5 DnD → LayerDocument）**。原因：浏览器拖放事件坐标是视口系，图层模型是页面系，需要一个显式的换算边界，且该边界是唯一需要理解 `zoom` 与 stage 宿主 rect 的地方。
- 拖放载荷用自定义 MIME `application/x-rb-template-layer`，内容为 `{kind:"template-layer", templateId, layerIndex}`；只接受该精确 MIME 与 kind，避免任意 JSON 注入图层（`frontend-style` 边界校验）。
- 导航图标用 `<span class="tl-left-icon">` + `mask-image` + `background-color` 着色，不用 `<img>`：沿用 `home-visual-upgrade` / L-20261204-1 的实测结论——`<img>` 加载 `currentColor` SVG 时 CSS `color` 不影响像素，选中态无法真变蓝；因此真机指标改为 `maskImage !== "none"` 与选中项 `backgroundColor === "rgb(22, 100, 255)"`，不采用 naturalWidth。
- 文字/素材/模板三入口继续复用 `api.addLayer`；点击是键盘可达的降级路径（无障碍 + jsdom 测试）。

## 白名单（模式 A 任务级，14 文件）
> 原白名单 12 文件；security-reviewer 首轮发现 A04 无限加层 serious，按安全闸门补 2 个后端文件（最小补丁，无 schema/端点新增）。
1. `frontend/src/pages/TrueLayersPage.tsx`（导航/面板/模板图层行/保存模板/drop 回调）
2. `frontend/src/pages/TrueLayersPage.css`（6 项导航、AI 徽标、图层卡、拖拽态、响应式）
3. `frontend/src/components/TrueLayerCanvas.tsx`（HTML5 drop 宿主 + 坐标换算）
4. `frontend/src/api/client.ts`（`TrueTemplate` 类型、`listTemplates` 返回类型、新 `createTemplate`）
5. `frontend/src/pages/TrueLayersPage.test.tsx`（TDD 导航/模板层/保存/拖入）
6. `frontend/src/components/TrueLayerCanvas.test.tsx`（TDD drop 坐标）
7. `frontend/src/api/client.test.ts`（`createTemplate` 请求形状，如已存在）
8. `.impeccable.md`（视觉上下文）
9. `docs/specs/template-layer-composition/{spec.md,contract.md,features.json}`（3 件）
10. `docs/specs/template-layer-composition/progress/template-layer-composition.judge.md`
11. `docs/evidence/template-composition-{1440,768,375}.png` + `.json`（证据）
12. `TASKS.md` / `HANDOFF.md`（文档闭环）
13. `backend/app/core/true_layers.py`（A04：100 层硬上限 + z 钳制）
14. `backend/tests/test_true_layers.py`（A04 两条回归）

## 非目标
- 不改 `/editor`；不改后端 schema/端点；不做团队协作；不做形状图层编辑；不引入新 npm 依赖。
- 不做模板图层跨页拖拽（仅当前活动页）。
