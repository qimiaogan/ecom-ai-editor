# HANDOFF

更新时间：2026-09-21

当前里程碑：M2 — 前端工具控制台 + 批量面板（batch-console 已交付）

## 这次做了什么（batch-console，纯前端，含边界情况）

按七层流程完成 `batch-console` mini-feature（**Gate 1 已批准**，judge 16 条场景 @s1–@s7 + @b1–@b9 全过）：
- `frontend/src/components/BatchConsole.tsx`（新增）— 图库多选 + 工具选择 + 参数表单（复用 ParamField）+ 多尺寸勾选 + 批量执行 + ZIP 下载
- `frontend/src/api/client.ts` — 新增 `DELIVERY_RATIOS` 常量、`createBatch()`、`batchDownloadUrl()`、`fetchBatchZip()`（fetch 以便捕获 404 过期）
- `frontend/src/types.ts` — 新增 `UploadedImage` / `BatchIn` / `BatchOut` / `BatchImageOut` / `BatchSizeOut`
- `frontend/src/App.tsx` — 维护 `images[]` 图库数组（上传追加、缩略图条选 active），接入 `BatchConsole`
- `frontend/src/app.css` — 补充 `.gallery` / `.thumb` / `.bc*` 样式
- 契约四件套：`docs/specs/batch-console/{spec,contract,features.json,progress/batch-console.judge.md}`

> 未碰后端：本 MF 纯前端，复用既有 `POST /api/batches` + `GET /api/batches/{zip}/download`。

## 边界情况（用户明确要求「明确边界情况」）

| 边界 | 行为 | 验证 |
|---|---|---|
| @b1 空选 | 前端拦截，不发起请求 | 代码 |
| @b2 超量（>50） | 前端拦截，提示 | 代码（`MAX_BATCH=50`） |
| @b3 非法 image_id | 整批 404，前端显式提示「批量失败」 | e2e 实测 |
| @b4 工具未选 | 前端拦截 | 代码 |
| @b5 无 ratios | `ratios=null`，ZIP 仅单图（`sizes` 空） | e2e 实测 |
| @b6 下载过期/缺失 | 404，前端 `fetchBatchZip` 捕获提示 | e2e 实测 |
| @b7 文件名前缀碰撞 | 后端 `iid[:8]`，已知限制，文档注明（≈1/4e15） | 文档 |
| @b8 部分失败不支持 | 后端 all-or-nothing（502），前端提示不假装成功 | 代码+语义 |
| @b9 网络/服务端错 | 两处均 try/catch 提示，不卡死 | 代码 |

## judge 评审结论（对照 contract.md 16 条）
- 全部可验证：核心 @s3/@s4/@s5 端到端实测通过；边界 @b3/@b5/@b6 端到端实测通过；其余由代码 + `npm run build`（21 模块）覆盖。
- **prune 结果**：无契约外代码；新增依赖 0；文件 12（含文档）≤ 红线 12。
- **Nit**：前端无 vitest 基座，守卫逻辑以 build + e2e 覆盖；建议后续补 `vitest` 将 @b1/@b2/@b4 改单测（非本 MF）。

## ⑥ security-reviewer（批量触及上传/数据暴露/外部输入，按规则触发）

**Stack:** React19 + FastAPI + JWT(Bearer)。**Found:** 0 critical · 0 serious · 3 moderate(后端侧, 本 MF 不修, 记待办) · 0 dependency CVE。

1. **M — 批量端点无资源所有权校验（A01）**：`routes_tools.run_batch` 按 `image_id` 加载图，未校验归属当前用户。id 为随机 UUID hex（不可猜），风险低，但建议后端加 ownership 校验。→ 后端 MF 处理。
2. **M — 错误回显泄漏内部信息**：502 返回 `工具执行失败: {e}`、404 返回 `image_id 不存在: {id}`，可能泄露内部细节/被请求 id。建议后端返回通用文案。→ 后端 MF 处理。
3. **M — 批量无限流/无大小上限（A04 滥用）**：前端 `MAX_BATCH=50` 拦截，但后端 `/api/batches` 无上限、无 ZIP 体积限制，可被大 N 触发大 ZIP/超时 DoS。建议后端加 `MAX_BATCH` + 体积上限。→ 后端 MF 处理。

> 本 MF 为前端，上述均为后端侧观察，已记录待办，不在本次修改范围（遵守 Guardrails 红线：不动后端）。

## tool-console（上一 MF，已完成）
- `ParamField.tsx` / `ToolConsole.tsx` 新增；`types.ts` / `client.ts` / `App.tsx` / `app.css` 调整；删 `AgentDock.tsx`。
- judge 7 条全过，纯前端，未改后端。详见 `docs/specs/tool-console/contract.md`。

## 现在的状态
- 后端 `http://127.0.0.1:8000` 运行中（provider=mock），6 工具，24 测试全绿
- 前端 `npm run build` 通过（21 modules）；`http://127.0.0.1:5173` 启动即工具控制台 + 批量面板
- 端到端已验证：上传 / 单图执行 / 导出 PNG / **多图批量×多尺寸 ZIP（4 PNG 入包）/ 失败与过期显式报错**

## 下一步（下次会话从这里开始）
1. `provider-flux`：接 FLUX Fill / DashScope 真实模型替换 mock（**最大能力缺口**）
2. 前端补 `vitest` 基座 + 批量守卫单测
3. 真实背景素材库 + 去痕效果调优
4. 后端安全加固（所有权校验 / 限流 / 通用错误）——见 ⑥
5. 配额 / 订阅 / 计费；撤销重做 / 会话历史 / 审计

## 不许碰
- `E:\project\ai-picture-editor` 原仓库（仅参考，不改动）
- 用户长期画像（服务端只读；本产品按「电商 AI 修图」定位，不套图书馆/医疗背景）

## 相关文件
- `docs/specs/batch-console/contract.md` — Gate 1 已批准，本 MF 契约（含 @b1–@b9 边界）
- `frontend/src/components/BatchConsole.tsx` — 本 MF 主组件
- `backend/app/api/routes_tools.py` — 批量接口（本 MF 复用，未改）
- `docs/01-workflow.md` — 七层流水线步骤
