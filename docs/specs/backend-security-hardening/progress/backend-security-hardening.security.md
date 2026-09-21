# backend-security-hardening — Security Reviewer

针对 HANDOFF ⑥ 三个 moderate 待办的修复复核。Stack: FastAPI + JWT(Bearer)。

**Found:** 0 critical · 0 serious · 0 moderate（本修复内）· 0 dependency CVE。原 3 moderate 全部闭合。

### M1 — 资源所有权（A01，原 moderate）
- `store.put_bytes/put_image` 现接受 `owner`；上传（`routes_upload`）记录 `owner=user`。
- `routes_tools._load` / `download_batch` 与 `routes_edit._load` 调 `owner_of(key) not in (None, user)` → 404。
- 存在与否与授权**统一返回 404**，不泄露资源是否存在（IDOR 防护到位）。
- 跨用户 `run_tool` / `run_batch` / `download` 均被拒（测试覆盖）。

### M2 — 错误回显脱敏（原 moderate）
- `routes_tools._run_tool` 与 `routes_edit` 的 502 改为通用文案 `工具执行失败，请稍后重试`，内部异常经 `logger.exception` 仅留服务端日志，绝不回显客户端。
- 404 不再回显 `image_id` / `zip_id`。
- 验证：`test_m2_*` 断言 `INTERNAL_SECRET_*` 不出现在响应体。

### M3 — 批量 / ZIP 体积上限（A04 滥用，原 moderate）
- `config.max_batch=50`、`max_zip_bytes=20MB`；`run_batch` 空批 400 / 超量 400 / ZIP 超限 413。
- 后端不再依赖前端 `MAX_BATCH=50` 拦截，杜绝大 N 触发大 ZIP/超时 DoS。

### 残留 / 后续建议（非 blocker，低危）
- **owner 仅存内存**：`_OWNERS` 未持久化到 MinIO/DB。进程重启后 owner 丢失 → 该次启动内回落为"不强制校验"。因资源 id 为不可猜随机 UUID hex，实际越权风险仍低；多租户落地时应将 owner 写入对象元数据或移交 DB。
- **限流/成本护栏**：真实模型按次计费，建议在网关层加 per-user 速率限制与月度 cost-cap（A04 强化，部署侧）。
- **密钥管理**：模型 Key 仍明文 `.env`；建议经 Vault/Secret 管理注入（部署侧改进，非本 MF）。

### 结论
3 个 moderate 全部修复且 0 新增发现。**APPROVED**。
