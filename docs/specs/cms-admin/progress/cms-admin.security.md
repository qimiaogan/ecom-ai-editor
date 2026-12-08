# 素材后台安全评审记录

评审时间：2026-12-08（首轮 + 修复后复核）
评审结论：首轮「有条件 APPROVED」→ 修复 S1/M1/L1/L2 后 **APPROVED**。

## 首轮发现与修复

| 级别 | 问题 | 修复 |
|---|---|---|
| Serious S1 | 上传接受任意 `image/*`，SVG 可造成同源存储型 XSS（读取 JWT） | `routes_cms.py` 上传改为 `png/jpeg/webp` 严格白名单 + Pillow `im.verify()` 魔数校验 + 声明类型与检测类型一致；读取端 `X-Content-Type-Options: nosniff` |
| Moderate M1 | 归档/软删素材仍可公开读且缓存 30 天 | `read_cms_asset` 查库：仅当 asset 仍被 `published` 活动（在时间窗内）或 `published` 素材引用时放行；缓存改 `private, max-age=300` |
| Low L1 | 10MB 限制在整文件读入内存后才生效 | 流式读取 `read(MAX+1)`，超限立即 413 |
| Low L2 | asset_id 校验弱于注释（仅 startswith） | `re.fullmatch(r"cms-[0-9a-f]{32}")` |

## 修复后核对

- A01 访问控制：`/api/admin/**` 全部 `Depends(get_current_admin)`；`/auth/me` 只返回本人信息且 `is_admin` 服务端判定；前端守卫与入口均信 `/auth/me`。通过。
- A03 注入：SQLAlchemy ORM 参数化查询，无字符串拼接 SQL。通过。
- A05 安全配置：上传白名单 + 魔数校验 + 流式上限；`filename` 不参与路径。通过。
- A07 认证：JWT HS256 固定算法、验签/过期/套餐版本校验；admin_set fail-closed（默认空 = 无人是管理员）。通过。
- A08 数据完整性：审计 actor 来自依赖非请求体；`extra="forbid"` 防越权改 status/created_by；审计与业务同事务；软删被公开读过滤。通过。
- XSS：无 `dangerouslySetInnerHTML`；React 文本转义；素材读 nosniff。通过。
- 无新增依赖、无硬编码密钥、无外链追踪。

## 放行条件核对

- [x] S1 已修并有回归测试（`test_s7_svg_upload_rejected`）
- [x] M1 已修并有回归测试（`test_s5_archived_asset_not_publicly_readable`）
- [x] L1/L2 已修
- [x] 后端依赖 CVE：未安装 pip-audit，本次未新增依赖（如实标注）

结论：**APPROVED**（遗留：后端依赖 CVE 未自动扫描，因未新增依赖暂不阻断）。
