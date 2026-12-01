# provider-real-generation — 契约（模式 B）

目标：文生图接真实 provider；FLUX Fill 具备真机可用性（缺 Key 时 fail-closed，不静默 mock）。

## 场景
- @s1 `DashScopeProvider.generate()` 用 `wanx2.1-t2i-turbo` + `text2image/image-synthesis`，异步任务轮询取图并还原请求尺寸。
- @s2 任务 FAILED / 网络错 / 缺 Key 均抛 `ProviderError`，不返回占位图。
- @s3 `FORCE_MOCK=false` 时 `text_to_image` 经路由选真实 provider（`standard_provider=dashscope`）。
- @s4 FLUX Fill 真机可用（**NOT RUN**：本环境 `.env` 的 `FLUX_API_KEY=false` 为占位值，403；实现/单测就绪，待有效 Key 后复跑）。

## 边界
- @b1 FLUX Key 占位值（`false/none/null/change-me`）按缺 Key 处理，显式抛错，不发裸请求。
- @b2 DashScope 文生图 `input` 同时要求 `text` 与 `prompt` 字段（真机 400 提示 `input.prompt should not be null`）。
- @b3 真实模型调用失败 → 端点 502，不降级 mock。

## 验证
- `tests/test_dashscope_generate.py`（3）、`tests/test_provider_flux.py`（含占位 Key 测试）、全量 pytest **142 passed / 1 skipped**。
- 真机：`docs/evidence/live-t2i-dashscope.png`（768×768 白底耳机）、`docs/evidence/live-provider-status.json`（FLUX 状态如实标注 NOT RUN）。
