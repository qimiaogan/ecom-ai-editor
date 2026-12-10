# 素材中心与工具入口 — 契约（用户已批准）

> 批准时间：2026-12-08。用户确认 4 点：收藏独立 / 使用过的素材进我的空间 / 恢复原位 / 真删 / SVG 图标。

## C1 数据模型

- 三张表，沿用 `models.py` 单文件 + `create_all`（不引入迁移工具）：
  - `user_asset`：id, owner, name, category, source(`upload`/`template`/`result`), ref_asset_id, deleted_at(null=正常), created_at
  - `favorite`：owner, target_type(`material`/`asset`), target_id, created_at，主键 (owner,target_type,target_id)
  - `recycle_bin`：id, owner, target_type(`asset`/`favorite`), target_id, deleted_at, original_payload(JSON 文本)
- 所有查询强制 `owner == get_current_user()`，跨用户访问 404（IDOR 防护）。

## C2 我的空间

- `GET /api/library/assets` → `{items: UserAsset[]}`，只含 `deleted_at is null`，按 created_at 倒序。
- `POST /api/library/assets` body `{name, category, source, ref_asset_id}`，source 白名单 upload/template/result。
- `DELETE /api/library/assets/{id}` → 软删：写 recycle_bin（含 original_payload），置 deleted_at，不物理删行、不删 MinIO。
- 「使用过的素材自动进我的空间」：用户点素材卡进工作台（template）、上传图片（upload）、工具产出结果（result）时，前端调 `POST /api/library/assets` 登记；失败静默（不能阻断修图主流程）。

## C3 收藏夹

- `GET /api/library/favorites` → `{items: 收藏项 + 目标标题/缩略图的 join 结果}`。
- `POST /api/library/favorites` body `{target_type,target_id}`，target_type 白名单 material/asset；目标必须存在且可见（material 必须 published；asset 必须属于当前用户且未删）。
- `DELETE /api/library/favorites/{target_type}/{target_id}` → 取消收藏（物理删行）。
- 收藏不复制素材到我的空间（用户明确：收藏是收藏的）。

## C4 回收站

- `GET /api/library/recycle` → `{items: RecycleItem[]}`，只含当前用户。
- `POST /api/library/recycle/{id}/restore` → 按 `original_payload` 恢复到原位：
  - `asset`：清 user_asset.deleted_at；若原位是 favorite，则重建 favorite 行。
  - 恢复后从 recycle_bin 删除该行。
- `DELETE /api/library/recycle/{id}` → 永久删除：若 target_type=asset 且 ref_asset_id 非空，删 MinIO 对象；清 user_asset/favorite 残留行；删 recycle_bin 行。二次确认由前端弹窗承担。

## C5 首页工具区与导航

- 首页工具区 6 张卡，图标为本地 SVG（`frontend/public/icons/tools/*.svg`，无外链/脚本）：
  - 一键抠图 `matting` / 裁切改尺寸 `deliver` / 智能设计 `text_to_image` / 去杂物 `erase` / 调色 `adjust` / 扩图 `outpaint`
- 每张卡 → `/editor?tool=<真实tool_id>`，必须都是后端已注册工具（核对 `builtin.py`）。
- 左侧导航改为：热门推荐 / 模板中心 / 最近使用 / 我的空间 / 素材库 / 收藏夹 / 回收站；**删除「修图工作台」导航项**。
  - 变更原因（任务 128）：各页面各写一份导航，导致点收藏夹/回收站跳到 `/library/*` 后侧边栏换成另一套（少「最近使用/我的空间」），用户报「其他侧边栏消失」。现统一为 `frontend/src/components/AppSideNav.tsx` 单一数据源，首页/模板中心/我的空间/素材页共用。
  - 「最近使用」= 历史记录入口（`/editor?view=history`），不是「修图工作台」导航项，仍不违反 @s2 的原意。
- 热门推荐 → `/`（首页效果图库按默认排序）；模板中心 → `/templates`（模板中心列表页）。
- 我的空间 → `/space`（文件中转页）；素材库/收藏夹/回收站 → `/library/assets|favorites|recycle`，统一 `LibraryPage` + Tab。

## C6 测试与验证

- 每个 @s1..@s8 场景有对应测试（后端 pytest + 前端 vitest）。
- IDOR/越权/永久删除必须过 `security-reviewer`；模式 A 必须过 `judge`。
- 真机三断点（375/768/1440）验证首页工具区 6 卡、导航 5 项、LibraryPage 三 Tab。
