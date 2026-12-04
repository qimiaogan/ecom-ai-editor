# 首页工作台化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `/` 改造成企业工作台式首页，保留 `/editor` 为原编辑工作台。

**Architecture:** 首页使用独立组件、独立 CSS 和静态 TypeScript 数据；素材为本地 AI 生成图片。路由在 `App.tsx` 集中调整，`CreatePage` 的生成后跳转改为 `/editor`。

**Tech Stack:** React 19 + TypeScript strict + Vite + vitest + 本地 PNG 资产。

## Global Constraints

- 不复制 `ling.jd.com` 的图片、模板数据或登录态内容。
- 不新增后端接口；首期用静态数据。
- 前端 lint/tsc/build 必须绿，vitest 全绿。
- 真机 1440/768/375 必须无横向溢出、console 错误 0、图片资源 200。
- 每个逻辑绿点 micro-commit，最终 judge 评审。

---

### Task 1: 生成自有素材与静态数据

**Files:**
- Create: `frontend/public/templates/*.png`
- Create: `frontend/src/data/home.ts`
- Test: `frontend/src/data/home.test.ts`

**Interfaces:**
- Produces: `CAMPAIGNS`, `TOOL_GROUPS`, `HOME_TEMPLATES`, `CATEGORIES`, `templateSearchText(t)`.

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from "vitest";
import { CAMPAIGNS, HOME_TEMPLATES, TOOL_GROUPS, templateSearchText } from "./home";

describe("首页静态数据", () => {
  it("@d1 至少 4 张活动卡、3 组工具、12 张效果图", () => {
    expect(CAMPAIGNS.length).toBeGreaterThanOrEqual(4);
    expect(TOOL_GROUPS.length).toBe(3);
    expect(HOME_TEMPLATES.length).toBeGreaterThanOrEqual(12);
  });
  it("@d2 每张卡有分类、封面、prompt 与比例", () => {
    for (const t of HOME_TEMPLATES) {
      expect(t.category).toBeTruthy();
      expect(t.cover.startsWith("/templates/")).toBe(true);
      expect(t.prompt.length).toBeGreaterThan(10);
      expect(t.ratio).toBeTruthy();
    }
  });
  it("@d3 搜索文本包含标题、分类和标签", () => {
    const text = templateSearchText(HOME_TEMPLATES[0]);
    expect(text).toContain(HOME_TEMPLATES[0].title);
    expect(text).toContain(HOME_TEMPLATES[0].category);
    expect(text).toContain(HOME_TEMPLATES[0].tag);
  });
});
```

- [ ] **Step 2: 运行验证失败**

Run: `npm test -- --run src/data/home.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 生成 12 张本地效果图**

用 `image_gen` 生成到 `frontend/public/templates/`，覆盖：春节礼盒、冬季护肤、内容种草、年底清仓、美妆、耳机、运动鞋、家居、宠物、数码、服饰、食品。尺寸 `1024x1024`，风格写实电商棚拍/场景图，无文字。

- [ ] **Step 4: 实现静态数据**

按设计文档定义 `Campaign`、`ToolGroup`、`HomeTemplate`，导出 `CATEGORIES = ["全部", ...]`，`CAMPAIGNS` 4 项，`TOOL_GROUPS` 3 组，`HOME_TEMPLATES` 12 项；`templateSearchText(t)` 返回 `${t.title} ${t.category} ${t.tag} ${t.prompt}`。

- [ ] **Step 5: 运行验证通过并提交**

Run: `npm test -- --run src/data/home.test.ts`
Expected: PASS。
Commit: `feat(home): add local template assets and static data`

---

### Task 2: 首页组件与交互

**Files:**
- Create: `frontend/src/pages/HomePage.tsx`
- Create: `frontend/src/pages/HomePage.css`
- Test: `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `CAMPAIGNS`, `TOOL_GROUPS`, `HOME_TEMPLATES`, `CATEGORIES`, `templateSearchText` from `../data/home`.
- Produces: default export `HomePage`.

- [ ] **Step 1: 写失败测试**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import HomePage from "./HomePage";

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe("工作台首页", () => {
  it("@s1 渲染 4 张营销日历卡", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-campaign").length).toBe(4);
  });
  it("@s2 渲染 3 组工具入口", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-tool-group").length).toBe(3);
  });
  it("@s3 默认渲染 12 张效果图", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-template-card").length).toBe(12);
  });
  it("@s4 分类筛选只显示该分类效果图", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "美妆" }));
    const cards = document.querySelectorAll(".hp-template-card");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThan(12);
  });
  it("@s5 搜索按标题/标签/提示词过滤", () => {
    renderHome();
    fireEvent.change(screen.getByTestId("home-search"), { target: { value: "耳机" } });
    expect(document.querySelectorAll(".hp-template-card").length).toBe(1);
  });
});
```

- [ ] **Step 2: 运行验证失败**

Run: `npm test -- --run src/pages/HomePage.test.tsx`
Expected: FAIL，HomePage 不存在。

- [ ] **Step 3: 实现 HomePage**

组件包含：
- `useState` 管理 `category` 与 `query`；
- `filterTemplates = HOME_TEMPLATES.filter(t => (category === "全部" || t.category === category) && templateSearchText(t).includes(query.trim()))`；
- 顶栏：品牌、`input[data-testid="home-search"]`、指南/通知图标、账号区（复用 `api.currentUser()`）、登录/退出入口；
- 左侧导航：设计文档列出的 8 项；
- 营销日历：`.hp-campaign` 4 张；
- 工具区：`.hp-tool-group` 3 组，工具按钮 `Link to={`/create?prompt=${encodeURIComponent(tool.prompt)}`}`；
- 效果图：`.hp-template-card`，每张含 `<img src={t.cover}>`、`title`、`tag`、`ratio`，点击 `Link to={`/create?prompt=${encodeURIComponent(t.prompt)}&template=${t.id}`}`；
- 无结果时展示“没有匹配的效果图”。

- [ ] **Step 4: 实现 HomePage.css**

关键类名：`.home-page`、`.home-topbar`、`.home-layout`、`.home-sidebar`、`.home-main`、`.hp-campaign`、`.hp-tool-group`、`.hp-template-grid`、`.hp-template-card`。
断点：`@media (max-width: 900px)` 主网格 2 列；`@media (max-width: 560px)` 侧栏横向滚动、主网格 1 列。

- [ ] **Step 5: 运行验证通过并提交**

Run: `npm test -- --run src/pages/HomePage.test.tsx`
Expected: PASS。
Commit: `feat(home): add workbench homepage with gallery and filters`

---

### Task 3: 路由迁移

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/pages/CreatePage.tsx`
- Test: `frontend/src/App.test.tsx`

**Interfaces:**
- Consumes: `HomePage` default export.
- Produces: routes `/`, `/home`, `/editor`, `/landing`, `/auth`, `/create`.

- [ ] **Step 1: 写失败/调整测试**

在 `App.test.tsx` 顶部新增 `HomePage` 路由断言：渲染 `<App />` 在 `/` 时应出现 `document.querySelector(".home-page")`；所有原工作台用例先 `window.history.pushState({}, "", "/editor")` 再 `render(<App />)`。

- [ ] **Step 2: 运行验证失败**

Run: `npm test -- --run src/App.test.tsx`
Expected: FAIL，当前 `/` 仍是 EditorPage。

- [ ] **Step 3: 调整路由**

`App.tsx` 改为：

```tsx
<Route path="/" element={<HomePage />} />
<Route path="/home" element={<HomePage />} />
<Route path="/editor" element={<EditorPage />} />
<Route path="/landing" element={<LandingPage />} />
```

`CreatePage.tsx` 中 3 处 `nav("/")` 改为 `nav("/editor")`。

- [ ] **Step 4: 运行验证通过并提交**

Run: `npm test -- --run src/App.test.tsx`
Expected: PASS。
Commit: `feat(routes): move editor to /editor and home to /`

---

### Task 4: 全量验证、真机与交接

**Files:**
- Modify: `scripts/visual_check.mjs`
- Modify: `scripts/visual_check.test.mjs`
- Modify: `TASKS.md`
- Modify: `HANDOFF.md`
- Create: `docs/evidence/home-1440.png`, `home-768.png`, `home-375.png`

**Interfaces:**
- Consumes: 首页 DOM 类名 `.home-page`、`.hp-campaign`、`.hp-template-card`。

- [ ] **Step 1: 扩展真机脚本**

在 `visual_check.mjs` 的内联检查表达式中新增：
`homePage: !!document.querySelector(".home-page")`, `campaignCards: document.querySelectorAll(".hp-campaign").length`, `templateCards: document.querySelectorAll(".hp-template-card").length`；
主页 URL 检查条件：`homePage && campaignCards === 4 && templateCards >= 12`。
在 `visual_check.test.mjs` 增加相应参数解析断言。

- [ ] **Step 2: 跑全量验证**

Run: `npm run lint && npm test -- --run && npm run build`
Expected: 全绿。
Run: `node --test scripts/visual_check.test.mjs`
Expected: 全绿。

- [ ] **Step 3: 真机三断点**

用 agent-browser 或 `scripts/visual_check.mjs` 依次验收 `/`、`/editor`：
1440/768/375 截图保存到 `docs/evidence/home-*.png`，检查 `getBoundingClientRect`、横向溢出、console 错误 0、图片 HTTP 200。

- [ ] **Step 4: 文档与提交**

`TASKS.md` 标记任务 41 完成；`HANDOFF.md` 记录根因、设计、验证、限制。
Commit: `docs(handoff): close homepage workbench task`

---

## Self-Review

- 设计中的 4 活动卡 / 3 工具组 / 12 效果图 / 分类筛选 / 搜索 / 路由 / 素材 / 三断点均有任务覆盖。
- 未使用占位符；每个任务包含具体测试与实现约束。
- 类型名 `Campaign` / `ToolGroup` / `HomeTemplate` 在 Task 1 与 Task 2 一致。
