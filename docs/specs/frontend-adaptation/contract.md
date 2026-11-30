# frontend-adaptation 契约（P3 / mini-feature）

> 范围：仅前端适配，后端接口只读。所有端点均已在后端代码中存在，本特性不新增、不修改任何后端接口。

## 目标与边界

补齐四件事：文生图无图运行、历史面板、素材元信息展示、进度反馈。不触碰 Konva 画布实现；结果仍由 App 的工作区展示。

## 后端契约（只读事实来源）

| 端点 | 形状 | 前端用途 |
|---|---|---|
| `GET /api/history?limit=50` | `{ history: Array<{ ts:number, tool:string, image_id:string\|null, result_id:string, meta:object }> }` | 历史列表；对缺字段做容错（ts 可能为浮点秒、meta 可能非对象） |
| `GET /api/results/{result_id}` | `image/png` 字节流，owner 隔离（越权 404） | 点击历史条目取回结果图；`fetch` + Authorization → blob URL |
| `GET /api/assets/background` | `{ assets: Array<{ asset_id,width,height,filename:string\|null,content_type:string\|null,url }> }` | 素材卡片显示 filename，缺失回退 asset_id |
| `GET /api/edit/background-replace/stream?image_id=&prompt=&provider=` | SSE：`data: {"step":"select","msg":"…"}` → `fill` → `fuse` → `done` (`{"step":"done","result_id":"…"}`) | 后台换背景时显示步骤文本；需要 Authorization header，故用 `fetch` + `ReadableStream` 而非 `EventSource` |
| `POST /api/tools/{name}/run` | `{result_id,tool,meta}`；`body.image_id` 对 `category=generate` 允许为 `null` | 文生图无图执行 |

## 用户流程与状态

1. **文生图（无图）**：侧栏无需上传图片 → 工具清单中「文生图 / 营销图」可执行；提示「无需源图」；执行时 `image_id` 传 `null`；成功显示结果，失败显式报错且保留现状。
2. **背景素材元信息**：选中「换背景」→ 拉取本人素材；卡片显示文件名（filename 为空回退 asset_id）、尺寸与 content_type；选中态保持。
3. **历史面板**：位于侧栏批量面板之后，受 `authReady` 门控。加载中显示「历史加载中…」；成功显示最新在前条目（工具、时间、result_id 缩略标识）；空态「暂无历史记录」；错误态显式报错且可重试。点击条目 → `fetchResultUrl` → 回调 App 在工作区显示。
4. **进度反馈**：`background_replace` 且参数可被 SSE 端点完整表达（prompt 非空、无 bg_asset_id/strokes/points/seed，lighting/grain/blend 为默认值）→ 走 SSE，按钮区随 select/fill/fuse/done 更新步骤文本。其余情况走既有 `runTool`，仅显示「处理中…」；这是显式降级而非静默忽略参数。

## 组件与交互

- `ToolConsole`：新增 `noImageRequired` 派生值（`current?.category === "generate"`）；`run()` 仅对非 generate 校验 imageId；按钮 disabled 条件同步；素材卡片增加文件名行；新增 `progress` 状态与步骤文本。
- `HistoryPanel`（新）：props `{ onPick:(resultId:string, url:string)=>void }`；内部管理 `items/loading/error`；条目为 `<button>`，无 `dangerouslySetInnerHTML`。
- `App`：新增 `resultBlobUrl` 状态；`onResult` 清空 blob URL；历史回调同时设置 `resultId` 与 blob URL；`BeforeAfterSlider.afterUrl` 优先使用 blob URL（带 JWT 取回的图），否则回退既有 `api.resultUrl`（保持原行为）。
- `api/client`：新增 `listHistory`、`fetchResultUrl`、`streamBackgroundReplace`；`BgAsset` 增可选 `filename/content_type`；`runTool` 的 `imageId` 放宽为 `string | null`（后端已接受）。

## 边界与风险

- 结果图与素材图均需 JWT；`<img src>` 无法携带 Authorization，因此历史取回走 `fetch` + `URL.createObjectURL`，并在替换时 revoke 旧 URL。
- SSE 端点不支持素材/笔刷/点选/种子/融合参数；通过 gate 显式回退标准执行，并在 progress.md 记录。
- 历史条目字段容错：tool/result_id 缺失时跳过该条；ts 非法时不显示时间；meta 只做展示用，不解析为 HTML。

## 场景 → 测试映射

| 场景 | 测试位置 | 覆盖方式 |
|---|---|---|
| @f1 文生图无图可执行 + 显示无需源图 | `ToolConsole.test.tsx` | 单测（mock api） |
| @f2 历史成功/空态/错误 + 点击回调 | `HistoryPanel.test.tsx` | 单测（mock api） |
| @f3 素材 filename 显示与 asset_id 回退 | `ToolConsole.test.tsx` | 单测（mock api） |
| @f4 SSE 步骤文本更新 + Authorization | `ToolConsole.test.tsx`、`api/client.test.ts` | 单测（mock stream / mock fetch） |
| @f5 authReady 门控不回退 | `App.test.tsx` | 单测（mock api） |
| 真实浏览器点击验证 | 本任务不执行（无运行中的后端/浏览器会话）；progress.md 明确标注 | 未覆盖 → 由集成验收补 |
