# HANDOFF

更新时间：2026-09-21

当前里程碑：M1 — 后端工具层 + 首个前端功能（tool-console）

## 这次做了什么（tool-console，纯前端）
按七层流程完成 `tool-console` mini-feature：
- `frontend/src/components/ParamField.tsx`（新增）— 按后端 `param.type` 渲染控件，前端不硬编码任何工具专属表单
- `frontend/src/components/ToolConsole.tsx`（新增）— 从后端拉工具清单、按 category 分栏、自动生成表单、执行、失败提示、导出
- `frontend/src/types.ts` — 新增 `Tool / ToolParam / RunToolResp` 工具元信息类型，移除旧 `BackgroundReplace*` 遗留类型
- `frontend/src/api/client.ts` — 新增 `listTools()` / `runTool()`，移除旧 `backgroundReplace` / `streamBackgroundReplace`
- `frontend/src/App.tsx` — 接入 `ToolConsole`，移除硬编码换背景链路
- `frontend/src/app.css` — 补充 `.tc*` / `.pf*` 样式
- 删除 `frontend/src/components/AgentDock.tsx`（被 ToolConsole 取代的硬编码面板）
- 契约三件套：`docs/specs/tool-console/{spec,contract,features.json}` 状态 → `gate1=approved`，实现中

> 未碰后端：本 MF 纯前端，后端 `app/tools/*` 与 `routes_tools.py` 一行未改。

## judge 评审结论（对照 contract.md 7 条）
| 场景 | 结论 | 验证方式 |
|---|---|---|
| @s1 清单来自后端 | ✅ | `GET /api/tools` 返回 6 工具，元数据完整 |
| @s2 表单按 type 自动生成 | ✅ | ParamField 按 str/int/float/bool/enum/strokes/ratios 渲染，无工具专属分支 |
| @s3 执行并显示结果 | ✅ | e2e：上传→`POST /api/tools/recolor/run`→`result_id`→画布显示 |
| @s4 queued 防重复提交 | ✅ | 执行期间按钮 `disabled` + 显示「处理中…」；`queued` 标志由后端下发 |
| @s5 失败显式提示、保留原图 | ✅ | e2e：坏 `image_id`→404 显式报错；未知工具→404；前端 catch 后不覆盖原图 |
| @s6 结果可导出 PNG | ✅ | e2e：`GET /api/export/{id}` → 200 image/png |
| @s7 默认值来自后端 | ✅ | 切换工具时按 `param.default` 初始化控件初值 |

**prune 结果**：无契约外代码。新增依赖 = 0（仅 react 内置）。文件数 6（≤12），行数远低于 3000。
**遗留可清理项**（非本 MF 范围）：`CanvasStage.tsx` / `SelectionOverlay.tsx` 已无引用，是通用画布构建块，留待后续 region-selection MF 复用或清理。

## 现在的状态
- 后端 `http://127.0.0.1:8000` 运行中（provider=mock），`GET /api/tools` 6 工具，24 测试全绿
- 前端 `npm run build` 通过（20 modules，无错）；`http://127.0.0.1:5173` 启动即工具控制台
- 端到端已验证：上传 / 单图执行 / 导出 PNG / 失败报错

## 下一步（下次会话从这里开始）
1. Gate 1 批准 `batch-console`（批量面板：多图 × 多尺寸 × ZIP）——排队中
2. `provider-flux`：接 FLUX Fill / DashScope 真实模型替换 mock
3. 真实背景素材库 + 去痕效果调优
4. 配额 / 订阅 / 计费；撤销重做 / 会话历史 / 审计

## 不许碰
- `E:\project\ai-picture-editor` 原仓库（仅参考，不改动）
- 用户长期画像（服务端只读；本产品按「电商 AI 修图」定位，不套图书馆/医疗背景）
- 后端代码（本 MF 纯前端；后续 MF 若需后端改动，单独走契约 + Gate 1）

## 相关文件
- `docs/specs/tool-console/contract.md` — Gate 1 已批准，本 MF 契约
- `docs/01-workflow.md` — 七层流水线步骤
- `frontend/src/components/ToolConsole.tsx` — 本 MF 主组件
- `backend/app/tools/builtin.py` — 6 工具定义（参数元信息来源）
