# Spec: 编辑器空状态图层修复 + AI 助手右栏收纳

## 背景与目标
用户真机截图反馈两处体验问题，参照羚珑编辑页 `https://ling.jd.com/v4/design?template=2128677939535941634&type=edit`：

1. `/editor` 中间显示「先上传一张商品图，再选工具」空状态，右侧图层面板却仍列出 `flip_horizontal / upscale / rotate_90 / flip_vertical` 等历史结果图层；图层行最右的蓝色滑块没有可见文字，用户不知道是「透明度」。
2. `/design` 真图层编辑器的 AI 助手当前在左侧第一栏；用户已明确要求把 AI 助手移到右侧，左侧收成一排图标按钮（对齐羚珑左侧竖排入口 + 右侧属性/图层面板范式）。

目标：空状态不再显示无主图层；每个图层控件有可见中文说明；AI 助手在右侧可发现；两页视觉语言与羚珑一致但保留自有蓝白灰品牌与既有 data-testid。

## 场景

### S1 空状态图层判据（@s1）
- Given 当前没有上传图片（`activeId === null` 且 `images.length === 0`，不存在 `beforeUrl/afterUrl`）
- When 打开 `/editor`
- Then 右侧图层面板不渲染由 `/api/history` 派生的历史结果图层行；仅显示引导性空态文案（如「上传图片后显示图层」）。有图后图层面板照常显示背景层 + 结果层。

### S2 图层控件可见说明（@s2）
- Given `/editor` 已有图与图层
- When 查看任意图层行
- Then 透明度滑块旁有可见「透明度」标签（含当前百分比），选中/悬停有可读名称；可见/锁定/上移同样有中文 tooltip 或 aria-label。

### S3 AI 助手右栏（@s3）
- Given 打开 `/design`
- When 查看右侧面板
- Then 右侧提供「AI 助手」入口（与页面/图层并列 tab 或一排按钮），点击后显示 AI 描述输入与执行；左侧不再有 AI 助手内容面板。

### S4 左栏图标收纳（@s4）
- Given 打开 `/design`
- When 查看左侧
- Then 左侧是一排带图标与中文短标签的按钮（模板/文字/素材/抠图等），点击切换对应面板；`tl-left-*` data-testid 保持兼容（`tl-left-ai` 可保留为不渲染的别名或迁移到右侧，见 contract C3）。

### S5 视觉与回归（@s5）
- Given 1440 / 768 / 375 三视口
- When 真机打开两页
- Then 无横向溢出、console 0 error、截图与羚珑参照并排目视核对；既有测试（App/LayerPanel/TrueLayersPage）全绿。

## 约束
- 不改后端；不动与需求无关画布/工具逻辑；保留既有 `data-testid` 与 API 契约。
- 左栏图标沿用项目本地 SVG（`frontend/public/icons/`），不引入新依赖、不手绘新 SVG（复用现有 brand/nav/tool 图标）。
- 模式 A：TDD 红灯→实现→judge 复审；微 PR ≤12 文件。
