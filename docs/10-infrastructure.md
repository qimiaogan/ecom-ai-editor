# 部署与基础设施

更新时间：2026-11-30

## 中间件

一律复用公共栈 `D:\infra`，本项目不定义中间件容器、不拉镜像：

| 组件 | 本机原生地址 | 容器网络地址 |
|---|---|---|
| PostgreSQL 16 | 127.0.0.1:5433（库 `ecom`） | `postgres:5432` |
| Redis 7 | 127.0.0.1:6379 | `redis:6379` |
| MinIO | 127.0.0.1:9000（console 9001，桶 `ecom-ai-editor`） | `minio:9000` |

compose 通过 `external: true` 的 `infra` 网络接入。桶与表由应用启动/写入时创建。

## 环境变量

复制 `backend/.env.example` 到 `backend/.env` 后按环境修改；**绝不提交 `.env`**。

- `APP_ENV=dev|prod`；`FORCE_MOCK=true|false`；`DEFAULT_PROVIDER=mock|flux_fill|dashscope`
- `SECRET_KEY`：prod 必须替换为随机强值，否则后端启动直接拒绝（默认 `change-me-in-prod` 仅 dev）
- `CORS_ORIGINS`：逗号分隔前端域名；prod 不要填 `*`
- `FLUX_API_KEY` / `DASHSCOPE_API_KEY`：仅真实推理时配置
- `DATABASE_URL` / `REDIS_URL` / `MINIO_*`：原生与容器地址不同，见上表
- `QUOTA_DAILY=100`（免费层日配额）、`MAX_BATCH=50`、`MAX_ZIP_BYTES=20MB`、`MAX_ASSET_BYTES=10MB`

## 启动

本机开发（mock 离线可跑）：

```powershell
cd backend; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
cd frontend; npm run dev        # http://127.0.0.1:5173，代理 /api → 8000
```

生产 compose：

```powershell
$env:SECRET_KEY = '<random-strong-value>'
$env:CORS_ORIGINS = 'https://your-domain'
.\scripts\deploy.ps1            # 校验 compose → up -d --build → 轮询 /health
```

`docker-compose.yml` 已为 backend 设置 `mem_limit: 2g / cpus: 2`，frontend `256m / 0.5`。

## 资源估算（非压测）

| 组件 | 内存 | CPU | 镜像/磁盘 |
|---|---|---|---|
| backend uvicorn（单 worker） | 空闲 ~90–200MB WS，图片处理峰值 0.5–1.5GB | 1–2 vCPU | python-slim + opencv ≈ 400–600MB |
| frontend nginx | 20–50MB | <0.2 vCPU | ≈ 30–50MB |
| PostgreSQL / Redis / MinIO（共享栈） | 实测 109MB / 8MB / 134MB | 低 | 图片对象按量，建议 100GB 起 |

最小单机 **2 vCPU / 4GB RAM / 50GB 磁盘**；批量并发建议 4 vCPU / 8GB。当前无本地深度学习模型，**不需要 GPU**；若接本地 SAM2/BiRefNet 则需 8–16GB 显存。

## 生产约束与已知限制

- `app_env=prod` 时配额存储不可用 → 拒绝执行（fail-closed），避免多进程各自计数超发；dev 仍可内存降级。
- owner 落库失败后旧资源可能回到"未记录"兼容状态；上线前应回填 owner 并启用严格模式（当前仍向后兼容放行）。
- 编辑历史仍存进程内存，进程重启丢失；PG 落表待做。
- 真实模型未实跑（需 Key + `FORCE_MOCK=false`）；文生图真实 provider 未接。
- compose 部署尚未做真机验收；上线前需按下方清单逐项验证。

## 验收清单

1. `curl http://127.0.0.1:8000/health` → `{"status":"ok"}`
2. demo 登录 → Bearer token；`/api/tools` 返回 7 工具
3. 上传图片 → 单图执行 → 导出 PNG（结果图 blob URL 无 401）
4. 批量执行 → 多尺寸 ZIP 下载，超额返回 429
5. 真机视觉验证：`powershell -File scripts/visual-check.ps1 --url http://127.0.0.1:5173/ --out docs/evidence/deploy.png`，要求 `pass=true`、`errors=[]`
