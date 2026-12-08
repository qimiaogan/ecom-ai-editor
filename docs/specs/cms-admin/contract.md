# 素材后台（CMS Admin）— 契约（用户已批准）

> 批准时间：2026-12-08。用户消息「确认」+ 4 项决策（diff/软删/回落/MinIO）。

## 硬契约（不可协商）

### C1 权限

- 所有 `/api/admin/**` 接口必须 `Depends(get_current_admin)`，非管理员 **403**，无例外。
- `GET /api/auth/me` 返回 `{username: str, is_admin: bool}`，`is_admin` 由服务端 `sub in admin_set` 判定。
- 前端管理入口显示条件 = `/api/auth/me.is_admin === true`，不信任 JWT 前端解析。
- 直接访问 `/admin` 且非管理员 → 前端 `Navigate to="/"`，后端接口仍独立 403（双保险）。

### C2 公开读

- `GET /api/campaigns/active` → `{items: Campaign[]}`，只含 `status=published` 且 `start_at <= now <= end_at`，按 `sort_order` 升序。
- `GET /api/materials?category=` → `{items: Material[]}`，只含 `status=published`，可选分类过滤，按 `sort_order` 升序。
- 返回对象不含 `created_by`（内部字段），不含 MinIO 内部地址。

### C3 管理写

- 创建 `POST /api/admin/{campaigns|materials}` → 返回新对象 id；status 初始 `draft`。
- 更新 `PUT /api/admin/{campaigns|materials}/{id}` → 只允许改白名单字段；`id/created_by/created_at` 不可改。
- `publish` → status=published；`archive` → status=archived；`DELETE` → 软删（等同 archive，不物理删行）。
- 所有写操作必须写 `admin_audit`，`detail` 为 JSON 字段级 diff：`{"field": {"from": old, "to": new}}`，只含变化的字段。
- 审计 `actor` 取自 `get_current_admin` 返回值，不信任请求体。

### C4 素材存储

- `POST /api/admin/assets` 上传图 → MinIO，返回 `{asset_id: str}`，前端不得拿本地 `/templates-real/` 路径当新素材。
- 前端展示 MinIO 素材走带 JWT 的后端代理路径，不暴露 MinIO 端点/凭证。

### C5 首页回落

- 首页 `campaigns/materials` 拉接口失败（网络/5xx/超时）→ 回落 `home.ts` 静态数据，页面不白屏、不报错弹窗。
- 回落只在首页发生；`/admin` 管理页接口失败必须显式报错，不回落静态数据（避免管理员误以为写入成功）。

### C6 数据模型

- 三张表：`campaigns` / `materials` / `admin_audit`，字段见 spec.md。
- 沿用 `models.py` 单文件 + `create_all`（项目当前无迁移工具，不引入 alembic）。
- `status` 三态：`draft | published | archived`，非法值 400。

### C7 测试与验证

- 每个验收场景 @s1..@s8 有对应测试。
- 权限相关改动必须过 `security-reviewer`。
- 模式 A 必须过 `judge` 对照本 contract 评审。
- 真机验证首页（回落路径 + 正常路径）与 `/admin`（管理员可见/普通用户跳走）。

## 明确不做

- JWT 加 role 字段、users 表加 role 列（复用 `admin_set`）。
- 转 Java / 加 Java 服务。
- 团队空间/我的空间/收藏夹/回收站（无后端实现）。
- 营销日历首屏组件（活动作为接口驱动的素材展示）。
