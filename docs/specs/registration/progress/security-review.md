# 注册端点安全评审记录（2026-12-04）

范围：`05a3d33` 注册端点 + 多用户体系（User 表、bcrypt、JWT、所有权隔离）。
评审人：`security-reviewer`（只读）；整改后由 `judge` 复核。

| 级别 | 发现 | 整改 | 回归 |
|---|---|---|---|
| serious | 注册默认开放，生产可自助注册 | `allow_registration` 默认 `false`，`.env.example` 显式声明 `ALLOW_REGISTRATION=false`；路由 403 | `test_registration_can_be_disabled` |
| moderate | 白名单端点无滥用防护 | `REGISTRATION_RATE_LIMIT` 默认 5/IP/60s，`registration_windows` 唯一键 + 原子 upsert 为多 worker 事实源；limit≤0→429，DB 故障→503，均 fail-closed | `test_register_rate_limit`、`test_registration_rate_limit_is_atomic_under_concurrency`、`test_registration_rate_limit_zero_is_fail_closed`、`test_register_db_failure_returns_503` |
| moderate | bcrypt 静默截断 72 字节 | `validate_password()` 拒绝 >72 字节；注册 Pydantic 422、登录返回 401 | `test_register_rejects_bcrypt_overlong_password` |
| moderate | 保留名大小写绕过 | `casefold()` 覆盖 `demo` 与 `admin_set` | `test_register_rejects_reserved_username_casefold` |
| low | 错误回显服务端原文 | 前端按 HTTP 状态映射固定中文文案 | `Pages.test.tsx @p3c` |

复查结论（judge r1）：原进程内 `_rate_hits` 已移除，改 DB 共享限流；其余整改保留。
复查结论（judge r2）：check-then-insert 仍有并发绕过，已改为 `registration_windows` 原子 upsert + 8 线程并发回归；错配证据已删，其余 blocker 关闭。
复查结论（security-reviewer r2）：**APPROVED**——原子 upsert 真封并发绕过，SQL 参数绑定无注入，limit≤0→429 / DB 故障→503 fail-closed，限流在 bcrypt 前；非阻塞观察（固定窗口边界 2× 突发、代理 IP 配置、PG 真并发用例）已记录，`attempts=None` fail-open 隐患与死表清理已整改。
