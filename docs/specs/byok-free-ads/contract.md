# 契约：免费 BYOK + 修图优先（第一版）

对应 `docs/specs/byok-free-ads/spec.md`。

## 前端契约

| 场景 | 契约 |
|---|---|
| @s1 | `HomePage` 首屏渲染 `data-testid="home-start-retouch"` 与 `home-upload-image`。 |
| @s2 | `HOME_TEMPLATES`/`TOOL_GROUPS` 生成链接为 `/editor?tool=<tool>&prompt=<encoded>`；`EditorPage` 解析 URL；`ToolConsole` 接受 `initialTool` 并选中。 |
| @s3 | 模板卡链接携带 `prompt`；`EditorPage` 解析后填入 `examplePrompt`。 |
| @s4 | `api/client.ts` 导出 `setProviderConfig`/`clearProviderConfig`/`getProviderConfig`；Key 只写 `sessionStorage`，请求头名为 `X-Provider-Name` / `X-Provider-Key`。 |
| @s5 | `EditorPage` 不渲染 `usage`、套餐提示；保留账号和模型设置入口。 |
| @s6 | `SponsorBanner` 显示“赞助”，图片路径以 `/ads/` 开头，不含 `<script>`、第三方域名、追踪参数。 |

## 后端契约

| 场景 | 契约 |
|---|---|
| @s7 | `provider_context` 从请求头读取 `X-Provider-Name`/`X-Provider-Key`，通过 `ContextVar` 仅在请求生命周期存在；不写 `params`/`meta`/queue/SSE。 |
| @s8 | `resolve_provider(tool_name, explicit=None)` 优先采用 Header provider，其次 `explicit`，再走 cost_tier；`get_provider(name, api_key=None)` 把 key 传给实例，实例 key 优先于环境变量。 |
| @s9 | `redact_key(text, key)` 把异常文本中的 key 替换为 `***`。 |
| @s10 | 无 Header Key 时维持现有测试与 mock 行为。 |

## 验证映射

- @s1/@s2/@s3：`HomePage.test.tsx`、`Pages.test.tsx`、`App.test.tsx`、`ToolConsole.test.tsx`
- @s4/@s5/@s6：`client.test.ts`、`ProviderSettings.test.tsx`、`SponsorBanner.test.tsx`
- @s7/@s8/@s9/@s10：`backend/tests/test_byok.py`、现有 provider/tool 测试
- 真机：`scripts/visual_check.mjs` 增加首页主按钮/赞助位断言，工作台增加模型设置入口断言。
