# 技术总纲（RetouchBench）

> 文档与代码冲突时以代码为准。本文描述当前实现（2026-11-30），不是愿景清单。

## 定位

面向电商卖家的**编辑型** AI 修图工作台：上传已有商品图，用选区 + 工具指令换背景 / 改色 / 去杂物 / 抠图 / 调色 / 批量多尺寸交付。保留原图像素，结果可进画布精修。

## 技术栈

- 前端：React 19 + TypeScript + Vite + react-konva + Zustand 风格状态 + 原生 CSS（antd 因网络受限暂未装）
- 后端：Python 3.12（要求 3.11+）+ FastAPI + Pydantic v2 + SQLAlchemy 2 + LangGraph（规则式编排，LLM 规划未启用）
- 图像：PIL / numpy / OpenCV（`cv2.seamlessClone` 无缝融合）；本地启发式选区（SAM2 接口为占位，未部署）
- AI：Provider 抽象 —— `mock`（默认）、`flux_fill`（BFL）、`dashscope`（通义万相 inpaint）；文生图真实 provider 未接
- 存储：PostgreSQL（owner / quota / asset_meta）、MinIO（图片字节）、Redis（预留）、内存镜像（离线降级）
- 异步：单端点 SSE（`GET /api/edit/background-replace/stream`）；ARQ/Celery 队列未接入

## 目录分层

```
backend/app/
  api/        routes_auth / upload / tools / edit / export / assets / history
  core/       config / db / security / store
  providers/  base / mock / registry / router / flux_fill / dashscope
  tools/      base（ToolSpec）/ builtin（7 个工具）
  edits/      pixels / mask / segment / fusion
  agent/graph.py        自然语言 → 工具序列（规则式）
frontend/src/            App / api/client / components（ToolConsole、BatchConsole、HistoryPanel、CanvasStage 等）
docs/specs/<slug>/       spec / contract / features.json / progress（Gate 1 审批对象）
scripts/                 visual_check.mjs、verify_provider.py、deploy.ps1（均带 --help/测试）
```

## API 与认证

- 认证：`POST /api/auth/login`（form: username/password）→ Bearer JWT；业务端点均依赖 `get_current_user`。
- 授权：资源 owner 存 PG；越权与不存在统一 404（IDOR 防护），导出端点亦校验 `result_owner`。
- 接口形状：当前返回**裸 JSON**（如 `{tools:[...]}`、`{access_token:...}`、`{history:[...]}`），尚未统一为 AGENTS 要求的 `R<T>`；这是已知差异，后续版本统一。
- 计量：`consume_quota` 在所有执行路径（含 SSE）调用；超额 429；生产 DB 不可用时 fail-closed。
- 审计：`log_edit` 写进程内存历史（PG 未落表），`/api/history` 与 `/api/results/{id}` 供前端历史面板取回。

## 状态与一致性

- 三张 PG 表：`resource_owner`、`quota_usage`、`asset_meta`；进程启动回放内存镜像，写时写穿 DB。
- 配额：DB `FOR UPDATE` 行锁（跨进程）+ `_QUOTA_LOCK`（同进程）防超发；dev 离线可降级内存，prod 拒绝降级。
- 图片字节：MinIO 唯一持久源，不可用时内存降级（dev）；结果图前端一律经带 JWT 的 fetch → blob URL 显示。

## 安全约束

密钥只走环境变量（`.env` 已 gitignore）；生产必须设置强 `SECRET_KEY` 与 `CORS_ORIGINS`，否则启动失败。ORM 参数化查询；无 shell 拼接、无 `dangerouslySetInnerHTML`。Provider 白名单解析，缺 Key / 5xx / 超时抛 `ProviderError`，不静默降级 mock。

## 验证基线

- 后端 `pytest`：90 passed；前端 `vitest`：15 passed；脚本 pytest：4 passed；`npm run build` 通过。
- 真机视觉验证：`scripts/visual_check.mjs`（Chrome CDP 1440×900，DOM/尺寸/控制台断言 + 截图），证据在 `docs/evidence/`。
- 汇总记录：`docs/test-report.md`。
