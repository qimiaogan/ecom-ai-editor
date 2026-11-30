# frontend-adaptation 进度与验收映射（P3）

## 状态

实现完成，单测与构建通过，真机视觉验证通过。未提交（按要求）。

## 场景 → 测试 → 验证方式

| 场景 | 测试 | 单测覆盖 | 真机视觉验证 | 真实后端冒烟 |
|---|---|---|---|---|
| @f1 `category=generate` 无图可执行 | `ToolConsole.test.tsx` | ✅ mock api | ✅ 首屏渲染 | 开发时直连冒烟（原始响应未存档） |
| @f2 历史成功/空态/错误/点击回调 | `HistoryPanel.test.tsx`（4 例） | ✅ mock api | ✅ 首屏渲染 | 开发时直连冒烟（未存档） |
| @f3 素材 filename 显示 | `ToolConsole.test.tsx` | ✅ mock api | ✅ 首屏渲染 | 开发时直连冒烟（未存档） |
| @f4 SSE select/fill/fuse/done + JWT | `ToolConsole.test.tsx`、`api/client.test.ts`（2 例） | ✅ 四步序列与 JWT 断言 | ✅ 首屏无 console 错误 | 开发时直连冒烟（未存档），不声称"抓包存档" |
| @f5 authReady 门控不回退 | `App.test.tsx` | ✅ mock api | ✅ 首屏渲染 | — |

## 验证边界（不夸大）

- **真机视觉验证**：用 `scripts/visual_check.mjs`（Chrome CDP，1440×900，全新 profile）跑通，`pass=true`、`errors=[]`；截图 `docs/evidence/visual-check-p3.png`。按钮点击后的 DOM 变化只由 Testing Library 单测覆盖，不声称已在真人浏览器点过。
- **真实后端冒烟**：开发时直连 mock 后端验证过接口形状，但**原始响应未存档**，因此上表不再写"抓包确认"，只作为开发记录。
- **单测**：`npm test` → 5 files / 15 tests 全绿。
- **构建**：`npm run build` 成功（22 modules；Node 20.16 有 Vite 版本提示，不阻断）。
- **typecheck**：`npx tsc --noEmit` 无新增错误；仍有 3 个改动前既有错误（`cost_tier`、`BrushStroke`×2），不在本任务白名单内。

## SSE 消费状态：已真正接入

- `api/client.ts::streamBackgroundReplace` 用 `fetch` + `ReadableStream` 解析 `data:` 块，带 JWT；done 取 `result_id`，无 done 显式报错。
- `ToolConsole.run()` 仅在参数可被 SSE 端点完整表达时走流式，否则回退标准执行，避免静默丢参数。
- 评审 nit 已修：移除契约外的 `feather` 判断；测试补 `fuse` 事件断言。

## 评审整改（2026-11-30）

1. `<img src="/api/export/{id}">` 无法带 JWT → `App.tsx` 工具结果与历史结果统一改为 `fetchResultUrl` + blob URL。
2. 后端 SSE 端点原本不计量、不记审计 → 已补 `consume_quota` 与 `log_edit`，流式结果现进入历史面板；`routes_export.py` 同时补 owner 校验（A01）。
3. "真实 SSE 已抓包确认"无证据文件 → 降级为开发冒烟记录，真机证据以截图与 CDP JSON 为准。

## 剩余风险

- 自动化点击交互未覆盖；建议集成验收补一轮真实点击（文生图执行、历史回显、素材卡片）。
- 演示账号写死在前端、JWT 存 localStorage；生产需正式登录页与 CORS 收紧（P5）。
