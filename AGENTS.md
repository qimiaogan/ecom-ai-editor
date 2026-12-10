# 电商 AI 修图工作台（RetouchBench）— AI Agent 构建指令

> **角色**：你是一支全栈 AI 开发团队，负责从零构建「电商 AI 修图工作台」——一个面向电商卖家的**编辑型** AI 图片处理产品：用户上传已有商品图，用自然语言 + 选区指令让 AI「指哪打哪」地换背景、局部改色、去杂物、抠图、批量出图，结果可进画布精修、看不出 AI 痕迹。

---

## 产品定位（一句话与边界）

- **一句话**：把 AI 生图/修图变成电商工作流里一个**可控、批量、可复现**的标准步骤——用户描述意图，关键处自己精修，AI 负责重复活。
- **做**：编辑已有图（换背景 / 改色 / 去杂物 / 抠图 / 调色 / 批量）。**不做**：通用文生图玩具、C 端开放注册竞品、替代美工的全自动黑盒。
- **核心卖点**：「指哪打哪 + 原像素保留 + 无缝融合」——这恰好是 Midjourney/即梦式整张重生成做不到的，也是用户对象吐槽「AI 图总达不到想要效果」的解法。

## 技术栈（强制选型）

| 层 | 选型 |
|---|---|
| 前端 | React 19 + TypeScript strict + Vite + **react-konva**（画布/图层/选区）+ Zustand + Ant Design 5（面板/按钮等 chrome） |
| 后端 | **Python 3.11+ FastAPI** + **LangGraph**（Agent 多步规划）+ Pydantic v2 |
| AI 编排 | Provider 抽象层（FLUX.1 Fill / SDXL-Inpaint / DashScope / 智谱 / 本地 SD 一行切换）+ SAM2 选区 + ControlNet 保结构 + BiRefNet 抠图 |
| 图像处理 | OpenCV(cv2) / PIL / numpy（Poisson 无缝融合 cv2.seamlessClone、调色、对比） |
| 存储 | PostgreSQL（项目/历史/预设）+ MinIO（原图/结果/素材）+ Redis（队列/任务状态/SSE 通道） |
| 异步 | ARQ 或 Celery 任务队列 + Redis Pub/Sub 推 SSE 进度 |
| 部署 | Docker Compose 私有化（前端 Nginx + 后端 uvicorn + worker + PG + MinIO + Redis） |

> 注：本仓库是**自有产品**，参考 `ai-picture-editor` 的架构范式但不当教学项目；MuseUI 仅作前端交互借鉴（MIT）。后端用 Python，不用 Java。

---

## 安全铁律（AI 不可协商）

1. **每个端点都要有认证与授权**：业务接口必须带有效 JWT；白名单仅 `/auth/login`、`/auth/register`(可关)、`/health`、`/ws/**`(带 token)。权限校验缺失即视为缺陷。
2. **禁止硬编码密钥 / 凭证**：模型 API Key、JWT Secret、MinIO/PG/Redis 口令一律走环境变量或 `.env`（gitignore），**绝不准写进源码、AGENTS.md、README 等被跟踪文件**。
3. **只用参数化查询**：SQLAlchemy 用参数化 / ORM；禁止字符串拼接 SQL；禁止拼接 shell 命令；前端渲染用户输入走受控组件。
4. **失败时默认关闭**：认证、鉴权、签名校验出错 → 拒绝访问并上报，绝不「优雅降级」继续执行。
5. **输入校验与输出转义**：上传文件校验类型/大小/MIME；外部输入先白名单校验；禁止 `dangerouslySetInnerHTML` 之类直接插入。
6. **禁止无监督的破坏性命令**：递归删除、批量 kill、格式化等必须先说明再等用户确认。
7. **最小暴露面**：服务默认绑定内网；错误信息不得泄露堆栈/内部路径/Key。
8. **出图合规**：涉及用户素材不出域；不存储明文人脸/证件类敏感图（除非明确业务需要且加密）。

---

## UI 一致性铁律（用户历次反馈沉淀，AI 不可再犯）

> 来源：2026-12-10 用户连续反馈（任务 141–149）。每条都是用户明确表达过的不满，不是可选优化。

1. **共用即封装**：品牌、顶栏、侧栏、导航、页脚等跨页面共用 UI 必须封装成唯一组件（当前 `frontend/src/components/AppShell.tsx` + `AppShell.css`）。页面只允许传 `actions`/`footer`/兼容 className，**禁止在页面 CSS 里重复写 brand/topbar/sidebar 样式**。同一组件出现两种皮肤即视为缺陷。
2. **同功能不同入口必须一致**：从模板进工作台、从首页进工作台、从素材库进编辑器，导航与可用操作必须一致（用户原话「从模板进来的为什么跟从其他进来的不一样」）。
3. **页面间切换不得突兀**：热门推荐↔模板中心等平级页面必须共用 chrome（同为 `brand.svg` + 登录按钮 + 带图标侧栏），不得出现两套视觉。
4. **首屏不得跳变**：列表页数据到达前后高度必须稳定——骨架屏占位、loading 时计数区隐藏、筛选默认收起（任务 146）。
5. **控件必须可见可点**：对比滑块、AI 助手等控件不得被侧栏遮挡；视觉验证层必须有真实 CSS（分割线/遮罩），不能只是空 DOM。
6. **不可用的功能直接删**：如「最近使用」完全不可用就移除，不留死入口。
7. **导航分组按用户图对齐**：我的空间/收藏夹/回收站归入「我的内容」分组并带图标；分组在任意页面都竖向排列，不得被页面布局压成两列。
8. **用户要的功能必须闭环**：收藏 + 分享要能持久化、能在收藏夹查看、能复制完整链接，不能只放一个静默复制按钮。
9. **真机验证是 DoD 的一部分**：改 UI 必须用真浏览器量 DOM（`getBoundingClientRect` + `getComputedStyle`）并逐路径回归，不能只凭 tsc/vitest/build 通过；禁止只报 HTTP 计数就声称「渲染正常」。环境跑不起必须写明「未验证 + 需本地复核」。
10. **不引入页面级重复样式**：新增页面若需要 chrome，复用 `AppShell`；确需页面特有样式（背景色等）只用根类名，不得复制组件内部样式。

违反上述任一条，视为未完成。

---

## 上下文装载协议

开始任何代码生成前，先读：

| 顺序 | 文档 | 作用 |
|:--- |:--- |:--- |
| 1 | `docs/00-architecture.md` | 技术总纲：端口、统一 API 格式、JWT、存储约定 |
| 2 | `docs/10-infrastructure.md` | Docker 部署、端口对照、环境变量 |
| 3 | 按模块读对应 `docs/specs/<slug>/` | 功能契约（contract.md）+ 验收场景 |

> 公共约定（统一响应、分页、命名）全在 `00-architecture.md`，不在模块文档重复声明。

---

## 七层 Agent 团队（本仓库的核心）

详见 `.codebuddy/agents/`：

| 层 | 角色 | 职责 | 栈 |
|---|---|---|---|
| ① | `orchestrator` | 拆解需求、守 Gate、派发 specialist（**不写码**） | 栈无关 |
| ② | `pmo` | 对话产出 spec/contract/features.json | 栈无关 |
| ③ | `backend-dev` | 后端实现（FastAPI + LangGraph + Provider） | Python |
| ④ | `frontend-dev` | 前端实现（React + Konva 画布） | React/TS |
| ⑤ | `ui-designer` | 新 UI 先出稿（编辑器工作台视觉） | 栈无关 |
| ⑥ | `judge` | 对照 contract 评审（**不写码**） | 栈无关 |
| ⑦ | `security-reviewer` | 安全审计（auth/数据/外部输入才触发） | 栈无关 |

4 个栈无关层（orchestrator/pmo/judge/security-reviewer）通用；3 个 specialist（backend-dev/frontend-dev/ui-designer）按本栈实现。

---

## 工作模式与确认边界（两轨）

AI 默认全自治，**确认只发生在两端**：任务开始的需求澄清（≤2 问）、最终 merge/push。中间（写测试/写实现/跑测试/本地提交）一律不问。

### 两轨
- **模式 A（大架构/跨模块/新功能）**：走七层流（`.codebuddy/rules/workflow.md`）——重 spec + Gate 1 批准门保留。
- **模式 B（小任务/bug）**：走 `feature` / `fix` 技能（`.codebuddy/skills/`）——TDD 两阶段，全自治免审批，直到本地提交。

### 必须问（不可逆/外部影响）
`git push`、删文件、改 DB schema、改生产配置、改 CI、装全局包、动 `.env`、破坏性操作。

### 硬规则（代码是唯一事实来源）
1. 文档与代码冲突 → 以代码为准，先问人。
2. 修 bug 必须先加一条能复现它的测试，再修，测试永久保留。
3. 不许改测试来让测试通过；测试错了要报告，不许静默修改。
4. 不许重构任务范围外的代码。
5. 临时脚本放 `.agent/tmp/`，任务结束前清理。
6. 每完成一个任务，更新 `HANDOFF.md`。

### 完成定义（DoD）
- 全量测试通过（`pytest` 后端 / `vitest` 前端）
- typecheck + lint 无错误
- 无临时文件残留
- `HANDOFF.md` 已更新
- `judge` 评审通过（模式 A）；涉及 auth/数据触发 `security-reviewer`

---

## 实现优先级（分 Phase 交付，MVP 先打电商三痛）

### MVP（Phase 0–3，约 2.5 人月，单人可推）
```
脚手架(Docker+JWT) → 模板引擎+Provider抽象+单图生成+SSE
  → Konva 画布(图层/选区/调色/对比) → 批量引擎+打包
```
MVP 第一个功能：**换背景**（background-replace，见 `docs/specs/background-replace/`）。

### 后续 Phase
- 局部改色（recolor）、去杂物（remove-object）、抠图（matting）
- 电商专用：同款多色、批量场景图、导出多尺寸（1:1/4:5/9:16）
- 账号/云存储/订阅计费（变现层）

---

## 文档索引

| 文档 | 内容 | 何时读 |
|:--- |:--- |:--- |
| `docs/00-architecture.md` | 技术总纲 | 所有 Phase 首次生成前 |
| `docs/10-infrastructure.md` | 部署 | 所有 Phase |
| `docs/specs/<slug>/` | 功能契约 | 做该功能前 |
| `docs/adr/` | 架构决策记录 | 技术选型争议时 |

## 交付前自检

1. 命名一致性：API 路径、表名、字段名与 `00-architecture.md` 一致
2. 依赖纯净：不引入不该有的依赖
3. 响应格式：所有 REST API 返回统一 `R<T>`（见架构总纲）
4. 日志格式：`[时间] [级别] [服务] [请求ID] 消息`
5. 每个 spec 场景 `@s1..@sn` 有对应测试

## 安全交付自检（OWASP Top 10 必检）

完成以下任一类代码后，AI **必须**对照 OWASP Top 10 自查并在汇报给结论（格式：`已检查：A01…A10；问题：无/具体；不确定标注需人工审查`）：新增/修改端点、处理用户输入、DB 查询/文件操作、认证授权加密签名、新增依赖。机器兜底：pre-commit 挂 `gitleaks` + `semgrep`，CI 同跑，高危阻断。
