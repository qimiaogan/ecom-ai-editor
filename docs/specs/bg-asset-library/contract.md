# bg-asset-library — Contract

> 用户批准本契约（Gate 1）后，orchestrator 才派 specialist 实现。每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。
> 边界情况为一等公民：@b1–@b7 必须全部有测试与明确错误码。

状态：pending_gate1（待用户批准）

## mini-feature: bg-asset-library（@s1..@s6）

- @s1 上传背景素材：Given 已认证用户 + PNG/JPG/WEBP 文件（≤10MB），When `POST /api/assets/background`，Then 返回 `asset_id` 且记录 owner
- @s2 列举素材：Given 已认证用户，When `GET /api/assets/background`，Then 仅返回该用户上传的素材列表（含 id/url/尺寸）
- @s3 换背景·素材模式：Given `background_replace` 传 `bg_asset_id`，When 执行，Then 用该素材图作背景（不调生成模型）+ `deai` 去痕融合，返回结果（产品像素来自原图）
- @s4 换背景·prompt 模式：Given 不传 `bg_asset_id` 仅传 `prompt`，When 执行，Then 行为同现状（模型生成背景）
- @s5 省模型：Given `FORCE_MOCK=true` + 素材模式，When 执行，Then 仍成功出图（素材模式不依赖真实模型）
- @s6 删除素材：Given 本人 asset，When `DELETE /api/assets/background/{id}`，Then 删除成功；他人引用被拒

## 边界（@b1–@b7，一等公民）

- @b1 素材不存在：传 `bg_asset_id` 查不到 → 404，绝不降级用 prompt 生成
- @b2 越权：用他人 asset_id → 404（与存在与否统一，防 IDOR 探测）
- @b3 格式非法：非 PNG/JPG/WEBP → 400
- @b4 超限：>10MB → 413（承接 HANDOFF ⑥ M3 精神）
- @b5 既无 `bg_asset_id` 也无 `prompt` → 400（必须给背景来源）
- @b6 素材尺寸/比例不匹配 → 自动 cover resize 成画布，不报错
- @b7 删除他人素材 → 404（owner 校验）

## 禁止（Guardrails 红线）
- 不许为省事让素材模式静默降级回 prompt 生成（@b1）。
- 不许在素材模式调用生成模型（@s5 明确不调）。
- 不许删除既有 `prompt` 模式（@s4 向后兼容）。
- 不许引入新存储依赖（复用 `core/store.py`）。
- 单 PR ≤12 文件。

## 验收（DoD）
- 后端 pytest：素材 store + 4 端点 + background_replace 双模式，覆盖 @s1–@s6 与 @b1–@b7，全绿。
- 前端：ToolConsole 素材选卡 + 上传，vitest 或 build 通过（前端单测基座已就绪，可加 1 例）。
- judge：每条 @s 有测试，0 blocker。
- security-reviewer：owner 隔离（@b2/@b7）+ 格式/大小校验（@b3/@b4）0 moderate。
- commit ≤12 文件，走 flat typed 分支（本仓库斜杠分支名无法建 loose ref，沿用 plumbing/ff master）。
