# 电商 AI 修图工作台（RetouchBench）

面向电商卖家的**编辑型** AI 图片处理产品：上传已有商品图，用自然语言 + 选区指令让 AI「指哪打哪」地换背景、局部改色、去杂物、抠图、批量出图，结果进画布精修、看不出 AI 痕迹。

> 区别于 Midjourney/即梦：它是整张重生成，可控性差；本产品保留原图像素，只在选区里改，且结果可像美工一样精修 —— 正好解决"AI 图总达不到想要效果"的痛点。

## 技术栈

- 前端：React 19 + TypeScript + Vite + react-konva + Zustand + Ant Design 5
- 后端：Python 3.11+ FastAPI + LangGraph + Pydantic v2 + SQLAlchemy 2
- AI：Provider 抽象（FLUX.1 Fill / SDXL-Inpaint / DashScope / 智谱 / 本地 SD）+ SAM2 选区 + ControlNet + BiRefNet 抠图
- 图像：OpenCV / PIL / numpy（Poisson 无缝融合）
- 存储：PostgreSQL + MinIO + Redis（队列/SSE）
- 部署：Docker Compose 私有化

## 七层 Agent 开发流

本仓库用一套 Spec-Driven + TDD 的七层 Agent 流水线开发（详见 `.codebuddy/`）：

`orchestrator → pmo（写契约）→ ⏸Gate1 → backend-dev / frontend-dev / ui-designer（实现）→ judge（评审）→ security-reviewer（按需）→ micro-commit`

- 4 个栈无关层通用；3 个 specialist 按本栈实现。
- 小任务走 `feature`/`fix` 技能（TDD 两阶段，全自治）。

## 中间件：复用公共栈 D:\infra（不自建、不拉镜像）

本项目**不定义任何中间件容器**，一律复用 `D:\infra` 那套共享实例：

| 组件 | 容器 | 本机原生地址（uvicorn / npm dev） | 容器网络地址（compose 加入 `infra`） |
|---|---|---|---|
| PostgreSQL 16 | `infra-postgres` | `127.0.0.1:5433` | `postgres:5432` |
| Redis 7 | `infra-redis` | `127.0.0.1:6379` | `redis:6379` |
| MinIO | `infra-minio` | `127.0.0.1:9000`（console 9001） | `minio:9000` |

- 项目 `docker-compose.yml` 只保留 backend/frontend，并以 `external: true` 加入公共网络 `infra`。
- 业务初始化由本项目负责：建库 `ecom`、建桶 `ecom-ai-editor`（`app/core/store.py` 自动创建）。
- 中间件不可用时自动降级（内存存储 / sqlite），离线链路仍可跑。

```powershell
# 公共栈（若未启动）
cd D:\infra; docker compose up -d
# 建库（幂等；无输出表示已存在）
docker exec infra-postgres psql -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='ecom'"
```

## 快速开始

### 后端（mock 模式，离线可跑通全链路）
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # FORCE_MOCK=true 默认即离线
pytest                         # 13 条契约场景全绿
uvicorn app.main:app --reload --port 8000   # http://127.0.0.1:8000
```

### 前端
```bash
cd frontend
npm install          # 网络受限时可直接复用现成 node_modules（见下方说明）
npm run dev          # http://127.0.0.1:5173（已代理 /api -> 127.0.0.1:8000）
```

> **当前依赖状态（临时）**：本机 npm 源极慢，故
> ① 暂移除 `antd`，UI 用原生元素 + `src/app.css`；
> ② 直接复用了 `E:\project\ai-picture-editor\frontend\node_modules`（react19 / konva10 / react-konva19 / vite8，8 秒复制完成），
> ③ `api/client.ts` 用原生 `fetch` 替代 axios。
> 待网络正常后 `npm install` 可恢复 antd（ADR-0001 的既定 UI 栈）。
> 页面启动时会自动用演示账号 `demo/demo1234` 登录。

### 生产（私有化）
```bash
FORCE_MOCK=false DEFAULT_PROVIDER=flux_fill FLUX_API_KEY=xxx docker compose up --build
```

> 演示账号：`demo / demo1234`（登录拿 Bearer token）。

## 文档

- `AGENTS.md` — 团队 + 产品简报 + 安全铁律
- `docs/adr/` — 架构决策记录
- `docs/specs/<slug>/` — 功能契约（contract.md = Gate 1 审批对象）
- `docs/00-architecture.md`、`docs/10-infrastructure.md` — 技术总纲 / 部署（待补）

## 现状

- [x] 七层 Agent 框架已移植到本仓库（Python/React-Konva 栈）
- [x] Gate 1 批准并实现：`docs/specs/background-replace/`（换背景，**13 条场景 pytest 全绿**）
  - `background-select` SAM2 选区 + 笔刷微调（mock 可跑）
  - `background-fill` Provider 注册表 + inpaint + SSE + 产品像素不变校验 + 失败不静默降级
  - `seamless-fuse` Poisson 无缝融合 + 前后对比 + PNG 导出
- [x] 后端骨架：FastAPI + JWT + Provider 抽象 + 内存/MinIO 存储 + SSE
- [x] 前端编辑器：react-konva 画布 + 选区叠加 + 笔刷 + 对比滑杆 + Agent 坞
- [x] 部署：docker-compose（backend/frontend/db/redis/minio）
- [ ] 切真实模型（FLUX Fill / DashScope）端到端调参
- [ ] 局部改色（recolor）/ 去杂物（remove）/ 抠图（matting）
- [ ] 批量引擎 + 多尺寸导出 + 打包
- [ ] 账号云存储 / 订阅计费（变现层）
