# 首页工作台化设计（2026-12-04）

## 目标

把 `/` 从营销长页改成企业工作台式首页：左侧导航 + 顶部搜索/账号 + 营销日历 + 工具分组 + 大量自有电商效果图瀑布流。工作台移到 `/editor`。

## 成功标准

1. `/` 首屏可见 4 张营销日历卡、3 组工具入口、至少 12 张效果图。
2. 分类 Tab 能筛选效果图；点击效果图带 prompt 进入 `/create`。
3. 1440 / 768 / 375 三断点真实浏览器无横向溢出、console 错误 0。
4. 素材全部为本项目 AI 生成资产，不复制羚珑图片或登录态数据。

## 不做的范围

- 不爬取、不镜像 `ling.jd.com` 的图片、模板元数据或用户数据。
- 不做团队空间、收藏夹、回收站的真实数据功能；导航项仅展示，不伪造已登录内容。
- 首期不改后端，不新增 API，模板数据以 TypeScript 静态数据提供。

## 信息架构

```text
/
├── 顶栏：品牌 / 全局搜索 / 指南 / 通知 / 账号 / 登录 / 退出
├── 左侧导航：热门推荐 / 模板中心 / 最近使用 / 我的内容 / 团队空间 / 我的空间 / 收藏夹 / 回收站
└── 主内容
    ├── 营销日历：4 张活动卡
    ├── 工具区：图片处理 / 主图工具 / 广告图工具
    ├── 全品类：6 个分类 Tab + 12 张效果图网格
    └── 点击卡片：/create?prompt=<模板提示词>&template=<模板 id>
```

## 视觉原则

- 白灰基底、蓝色仅用于主操作和选中态；不做紫色渐变、大圆角和营销化大标题。
- 工作台是“效果图优先”：卡片图占主要视觉面积，文字只做支撑。
- 1440 下左侧导航固定 200px，主区 4 列效果图；768 下 2 列；375 下 1 列，左侧导航横向滚动。
- 工具卡片密集但可扫读，沿用现有 `.btn` / `.app-topbar` 设计语言。

## 数据契约

```ts
type Campaign = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  cover: string;
  category: string;
};

type ToolGroup = {
  title: string;
  tools: Array<{ label: string; tool: string; prompt: string }>;
};

type HomeTemplate = {
  id: string;
  title: string;
  category: string;
  cover: string;
  prompt: string;
  ratio: string;
  tag: string;
};
```

## 组件边界

- `frontend/src/data/home.ts`：静态营销活动、工具分组、效果图元数据。
- `frontend/src/pages/HomePage.tsx`：首页组合与交互（搜索、分类筛选、卡片跳转）。
- `frontend/src/pages/HomePage.css`：首页专用样式，避免继续膨胀 `app.css`。
- `frontend/src/App.tsx`：路由调整，`/` 首页、`/home` 同首页、`/editor` 工作台。

## 路由变更

- `/`：新首页
- `/home`：新首页别名
- `/editor`：原工作台（原 `/`）
- `/landing`：保留旧组件但不作为主入口，避免既有测试失效
- `AuthPage` 登录成功仍进入 `/`（首页）
- `CreatePage` 生成/上传后进入 `/editor`

## 素材

- 首选 12 张 AI 生成电商场景图，放在 `frontend/public/templates/`。
- 卡片不引用外部域名，避免版权、隐私和离线不可用问题。
- 生成图需覆盖：春节礼盒、冬季护肤、内容种草、年底清仓、美妆/耳机/运动鞋/家居/宠物/数码/服饰/食品。

### 实施偏差决策（已接受）

2026-12-04 实施时 `image_gen` 权限确认超时，未获得生成许可；按用户「全自治、不提问」规程，采用 12 张本地自绘 SVG 场景图作为首期素材。该方案满足“自有素材、无外部版权/登录态数据、12 张效果图”的可交付目标，但视觉保真度低于写实 PNG。后续获得图像生成许可后，可直接同名替换为 PNG，不需要改组件或数据结构。

## 验证

- 单元测试：`HomePage.test.tsx` 覆盖 4 活动卡、3 工具组、12 效果图、分类筛选、卡片跳转。
- 全量：`npm test`、`npm run lint`、`npm run build`。
- 真机：Chrome CDP 1440/768/375 截图，检查真实尺寸、横向溢出、console 错误和效果图加载状态。
- 评审：judge 对照本设计审阅，blockers 必须清零。
