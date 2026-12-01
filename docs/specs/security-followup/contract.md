# security-followup — 契约（模式 B，security-reviewer 既有问题闭环）

## 场景
- @s1 上传端点校验 MIME（PNG/JPG/WEBP）、体积（≤20MB）、PIL `verify()` 与解压后像素（≤2000 万）。
- @s2 owner 严格模式：无归属记录的资源一律 404/False（dev 默认宽松兼容旧数据）。
- @s3 `backfill_owner(key,user)` 一次性回填旧资源归属（内存 + DB 双写）。
- @s4 生产护栏：默认 `SECRET_KEY` 与默认 MinIO 凭证任一存在即拒绝启动。
- @s5 配额 DB 故障：只有「dev + 本地 SQLite」允许内存降级；配置外部 DB 或生产即 fail-closed。
- @s6 `ValueError` 回显白名单：仅「未知 provider」可回显，其余内部文案统一 502 + 日志。
- @s7 依赖扫描脚本 `scripts/dependency_scan.py`：npm audit（生产依赖）+ pip-audit（可用时），缺扫描器标 SKIP 不臆断；接入 GitHub Actions CI。

## 边界
- @b1 `FLUX_API_KEY=false` 等占位值按缺 Key fail-closed（不发送裸请求）。
- @b2 严格模式下所有资源访问点（图片/ZIP/素材/结果/导出/历史）统一走 `owner_allowed()`。

## 验证
- `backend/tests/test_security_followup.py` 9 例（先红后绿）。
- 全量 pytest **151 passed / 1 skipped**；`python scripts/dependency_scan.py --skip-pip` → npm audit found 0 vulnerabilities、pip-audit SKIP。
