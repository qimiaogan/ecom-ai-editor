# compose-deploy — 契约（模式 B）

目标：私有化 compose 全栈（业务服务 + 公共 infra 栈）真机起服、端到端出图、必填配置与资源上限生效。

## 场景
- @s1 `scripts/deploy.ps1` 校验必填环境变量（prod 下 SECRET_KEY/CORS_ORIGINS/MINIO_*），`docker compose config --quiet` 通过，`up -d` 后 `/health` 200。
- @s2 端到端：登录 → 上传 → 编辑 → 批量 ZIP → 下载 ZIP（PK 头 + 字节数）。
- @s3 PG `ecom` 库表落地（create_all），容器内存/CPU 在 compose 限制内。
- @s4 私有化默认 `MATTING_PROVIDER=corner` 离线可用；u2net/SAM 需挂载 `~/.u2net` 并显式配置。

## 边界
- @b1 缺任一必填配置 → compose config 失败（`tests/test_compose_config.py`）。
- @b2 Windows 生成的 `package-lock.json` 只含 win32 原生 binding，容器内 `npm install` 重装解析 Linux 包；`.dockerignore` 排除宿主 node_modules。
- @b3 本环境 infra MinIO 使用默认凭证，只能以 `APP_ENV=dev` 做 smoke；生产环境未在本机验证（如实标注）。

## 验证
`docs/evidence/compose-deploy.json`、`compose-e2e.zip`；`tests/test_compose_config.py` 1 passed。
