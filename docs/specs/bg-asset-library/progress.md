# bg-asset-library — 评审裁决（judge + security-reviewer）

> 本 MF 由 orchestrator 派单、specialist 实现、Tester 端到端验证后，judge 与
> security-reviewer 对照 `contract.md` 出具裁决。结论：**0 blocker / 0 moderate**，可 micro-commit。

## judge 裁决（对照 contract）

| 契约条目 | 测试 / 实现落点 | 结论 |
|---|---|---|
| @s1 上传背景素材 | `POST /api/assets/background`；`test_s1_upload_returns_asset_id_and_records_owner` 断言 asset_id + 尺寸 + owner 注册 | ✅ |
| @s2 列举仅本人 | `GET /api/assets/background` + `store.list_assets(user)`；`test_s2_list_only_self` 断言增量仅本人、排除 alice | ✅ |
| @s3 素材模式换背景 | `builtin._background_replace` 走 `bg_asset_id` 分支（`mode=asset`，不调 provider）；`test_s3_asset_mode_replaces_background` 断言 meta.mode/provider | ✅ |
| @s4 prompt 模式兼容 | `builtin._background_replace` 无 `bg_asset_id` 走原 prompt 分支；`test_s4_prompt_mode_still_works` | ✅ |
| @s5 FORCE_MOCK 下成功 | 素材模式根本不调用 `resolve_provider`；`test_s5_asset_mode_works_without_real_model` 断言 provider=="asset" | ✅ |
| @s6 删除本人 | `DELETE /api/assets/background/{id}`；`test_s6_delete_self` 断言删后访问 404 | ✅ |
| @b1 素材不存在不降级 | `routes_tools._check_bg_asset` 校验存在性 → 404；`test_b1_missing_asset_404_no_fallback` | ✅ |
| @b2 越权统一 404 | `asset_owner(aid) not in (None,user)` → 404；`test_b2_cross_user_asset_404` | ✅ |
| @b3 格式非法 400 | `routes_assets` 白名单 `image/png|jpeg|webp`；`test_b3_invalid_format_400` | ✅ |
| @b4 超限 413 | `config.max_asset_bytes`（10MB）+ 大小校验；`test_b4_too_large_413` | ✅ |
| @b5 无来源 400 | `run_tool`/`run_batch` 校验 `bg_asset_id` 与 `prompt` 至少其一；`test_b5_no_source_400` | ✅ |
| @b6 比例自动 cover | `pixels.resize_to(bg, img.size, mode="cover")`；`test_b6_aspect_mismatch_auto_cover` 断言结果尺寸=原图 | ✅ |
| @b7 删除他人 404 | `store.delete_asset` owner 校验；`test_b7_delete_other_404` | ✅ |

**结论：13/13 场景+边界全部有测试覆盖，pytest 全量 57 passed（44 既有 + 13 新增）。0 blocker。**

## security-reviewer 裁决

本 MF 涉及「外部文件输入 + 新增上传/删除端点 + background_replace 新增参数 + 数据按用户隔离」，触发 security-reviewer。

| 风险面 | 处置 | 结论 |
|---|---|---|
| **IDOR（A01 越权读/删）** | 素材 key 统一记 `_OWNERS`；`list_assets` 仅返本人；`get_background`/`delete_asset`/`_check_bg_asset` 对「存在与否」与「是否授权」统一返回 404，不泄露素材是否存在 | ✅ 0 moderate |
| **滥用（A04 大文件）** | `max_asset_bytes=10MB` 服务端硬校验（`@b4` 413），不依赖客户端 | ✅ |
| **注入/解析** | 上传字节仅做 `content_type` 白名单 + 存储；访问时 `PIL` 解析失败即 404，不回显栈 | ✅ |
| **错误脱敏** | 复用既有 `logger.exception`，内部细节不回传客户端 | ✅ |
| **存储依赖** | 复用 `core/store.py`，未引入新存储依赖（契约红线） | ✅ |

**结论：owner 隔离（@b2/@b7）+ 格式/大小校验（@b3/@b4）全部到位，0 moderate。**

## 红线核查（Guardrails）

- ✅ 素材模式绝不静默降级回 prompt 生成（`@b1` 显式 404）。
- ✅ 素材模式不调用生成模型（`builtin` 直接 `resize_to` + `deai`，无 `resolve_provider`）。
- ✅ 既有的 `prompt` 模式完全保留（`@s4` 向后兼容）。
- ✅ 未引入新存储依赖（复用 `core/store.py`）。
- ✅ 单 PR ≤12 文件（实现 10 文件 + 契约 3 文件分两个 micro-commit）。
