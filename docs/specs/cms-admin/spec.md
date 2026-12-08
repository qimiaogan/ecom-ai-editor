# 素材后台（CMS Admin）— 功能规约

## 背景与决策（2026-12-08 用户确认）

用户提出：营销日历/素材需要按时间运营，写死在 `home.ts` 不是企业级；要一个后台管理。明确拒绝转 Java（"Java 通过 FastAPI 调用"多一跳、双栈、无收益），决定在现有 FastAPI 栈原生加后台。

用户确认的 4 项决策：
1. 审计记录 **JSON diff**（改前/改后字段级差异），不是只记动作。
2. 删除用 **软删**（status=archived），不硬删。
3. 首页接口失败时 **回落静态数据**（`home.ts`），不白屏。
4. 素材图存 **MinIO**（后台上传的图不进代码仓库）。

## 用户故事

- 作为管理员，我要在后台创建/排期营销活动，让首页按当前时间自动展示"进行中"的活动。
- 作为管理员，我要上下架效果图素材、维护分类/排序/prompt，让首页素材库由接口驱动。
- 作为管理员，我要看到每次改动的字段级 diff 审计，追溯谁在什么时候改了什么。
- 作为普通用户，我访问 `/admin` 被拒绝，且看不到管理入口。
- 作为普通用户，后端离线时首页仍能用本地静态数据正常展示。

## 范围

**做**：3 张表（campaigns / materials / admin_audit）、公开读接口、管理 CRUD、排期过滤、MinIO 素材上传、软删、diff 审计、`/admin` 前端管理页、管理员入口、首页接口驱动 + 回落。

**不做**：用户表加 role 列（复用现有 `admin_set` + `get_current_admin`，fail-closed）、JWT 加 role 字段（管理员判定走服务端即时生效）、转 Java、迁移工具（沿用 `create_all`）、团队空间/收藏夹/回收站（无实现，另立 backlog）、运营审核流（暂不需要）。

## 关键设计

### 权限

- 后端复用 `get_current_admin`（已存在，基于 `settings.admin_set`），所有 `/api/admin/**` 写接口与审计接口都依赖它。
- 新增 `GET /api/auth/me` 返回 `{username, is_admin}`，`is_admin = sub in admin_set`，供前端决定是否显示管理入口。普通 token 可调（只返回自己的信息）。
- 前端 `currentUser()` 仍从 JWT 读 `sub` 仅展示；是否管理员以 `/api/auth/me` 的服务端判定为准，不信任前端解析。

### 数据模型（models.py 追加）

- `campaigns`：id/title/subtitle/cover_asset_id/category/status(draft|published|archived)/start_at/end_at/sort_order/created_by/created_at/updated_at
- `materials`：id/title/category/prompt/ratio/tag/cover_asset_id/thumb_asset_id/status/sort_order/created_by/created_at/updated_at
- `admin_audit`：id/actor/action/target_type/target_id/detail(JSON diff)/ts

### 接口

公开读：
- `GET /api/campaigns/active` — `status=published AND start_at<=now<=end_at`，按 sort_order
- `GET /api/materials?category=` — `status=published`，按 sort_order

管理（全部 `Depends(get_current_admin)`）：
- `GET/POST/PUT /api/admin/campaigns[/{id}]`、`POST /api/admin/campaigns/{id}/publish|archive`、`DELETE /api/admin/campaigns/{id}`（软删）
- materials 同构
- `POST /api/admin/assets` — 上传图到 MinIO，返回 asset_id
- `GET /api/admin/audit` — 审计列表（分页）

所有写操作记 `admin_audit`，detail 为字段级 diff（只记变化的字段，新值为 `"<redacted>"` 的敏感字段不出现——本域无敏感字段，但仍禁止写入 token/key）。

### 素材图 URL

MinIO asset_id → 公开读取 URL 走现有 `/api/assets/...` 或新增 `/api/cms/assets/{asset_id}` 代理（带 JWT）。首页 img 用 blob/fetch 或允许匿名读的 CDN 路径，需安全评审确认；不把 MinIO 内部地址暴露给前端。

### 前端

- `/admin` 路由，独立管理布局（活动管理 / 素材管理 / 审计日志 三个 Tab）。
- 顶栏管理员可见「管理后台」入口（来自 `/api/auth/me.is_admin`）。
- 首页 campaigns/materials 从接口拉，失败回落 `home.ts` 静态数据。

## 验收场景

- @s1 管理员登录可见入口，普通用户不可见且直接访问 `/admin` 被跳走。
- @s2 公开读接口只返回 published 且时间命中的活动 / published 素材。
- @s3 管理 CRUD 创建/更新/发布/归档/软删走通，非管理员 403。
- @s4 每次写操作产生 admin_audit，detail 是字段级 diff。
- @s5 软删后 status=archived，公开读不再返回。
- @s6 首页接口失败回落静态数据，不白屏。
- @s7 素材图上传进 MinIO，返回的不是本地 public 路径。
- @s8 真机三断点首页/管理页无横向溢出，console 0。
