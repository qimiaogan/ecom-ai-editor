# 注册端点安全评审记录（2026-12-04）

范围：`05a3d33` 注册端点 + 多用户体系（User 表、bcrypt、JWT、所有权隔离）。
评审人：`security-reviewer`（只读）；整改后由 `judge` 复核。

| 级别 | 发现 | 整改 | 回归 |
|---|---|---|---|
| serious | 注册默认开放，生产可自助注册 | `allow_registration` 默认 `false`，`.env.example` 显式声明 `ALLOW_REGISTRATION=false`；路由 403 | `test_registration_can_be_disabled` |
| moderate | 白名单端点无滥用防护 | `REGISTRATION_RATE_LIMIT` 默认 5/IP/60s，`registration_attempts` DB 表为多 worker 事实源；limit≤0 / DB 故障 fail-closed 503 | `test_register_rate_limit` |
| moderate | bcrypt 静默截断 72 字节 | `validate_password()` 拒绝 >72 字节；注册 Pydantic 422、登录返回 401 | `test_register_rejects_bcrypt_overlong_password` |
| moderate | 保留名大小写绕过 | `casefold()` 覆盖 `demo` 与 `admin_set` | `test_register_rejects_reserved_username_casefold` |
| low | 错误回显服务端原文 | 前端按 HTTP 状态映射固定中文文案 | `Pages.test.tsx @p3c` |

复查结论（judge r1）：原进程内 `_rate_hits` 已移除，改 DB 共享限流；其余整改保留。
