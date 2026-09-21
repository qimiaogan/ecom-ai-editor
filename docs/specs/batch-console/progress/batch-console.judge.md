## Judge: batch-console  (@s1..@s7 + @b1..@b9)

**Stats:** 5 实现文件（BatchConsole.tsx / client.ts / types.ts / App.tsx / app.css）+ 3 契约文件；约 320 行前端新增。
**Scope:** 纯前端，未改后端，新增依赖 0，文件 12（含文档）≤ 红线 12。
**Gate 1:** 已批准（2026-09-21，用户「我同意走 Gate 1」）。

### Scenario → verification

| 场景 | 验证方式 | 结果 |
|---|---|---|
| @s1 工具清单来自后端 | 复用 `listTools`；`npm run build` 通过（21 模块） | ✓ |
| @s2 表单按 param.type 自动生成 | `ParamField` 复用；build 通过 | ✓ |
| @s3 多选 + 批量执行 | 端到端：`POST /api/batches` 返回 `zip_id` | ✓ 实测 |
| @s4 多尺寸交付 | 端到端：`results[].sizes`=['1:1','3:4']，ZIP 含 4 个 PNG | ✓ 实测 |
| @s5 下载 ZIP | 端到端：`GET /api/batches/{zip}/download` → 200 `application/zip` | ✓ 实测 |
| @s6 默认值来自后端 | `initialParams` 复用 | ✓ 代码 |
| @s7 执行期间防重复提交 | `disabled={!canRun}` + `running` | ✓ 代码 |
| @b1 空选拦截 | `selectedIds.size===0` 提前 return，不发请求 | ✓ 代码 |
| @b2 超量拦截 | `MAX_BATCH=50`，超限禁用提交 | ✓ 代码 |
| @b3 非法 image_id | 端到端：批量含坏 id → 整批 404，前端 catch 提示 | ✓ 实测 |
| @b4 工具未选拦截 | `!current` 提前 return | ✓ 代码 |
| @b5 ratios 仅发合法常量 | 端到端：无 ratios → `ratios=None`、`sizes` 空 | ✓ 实测 |
| @b6 下载过期 / 缺失 | 端到端：假 zip_id → 404，前端 `fetchBatchZip` 捕获提示 | ✓ 实测 |
| @b7 文件名前缀碰撞 | 后端 `iid[:8]` 已知限制，契约注明（碰撞 ≈1/4e15），前端不处理 | ✓ 文档 |
| @b8 部分失败不支持 | 后端 all-or-nothing（502）→ 前端 catch 提示，不假装成功 | ✓ 代码+语义 |
| @b9 网络 / 服务端错误 | `createBatch`/`fetchBatchZip` 均 try/catch 提示 | ✓ 代码 |

### Blockers
- 无。

### Nits
- 前端无自动化测试基座（无 vitest）。本 MF 沿用 tool-console 先例：以 `npm run build` + 后端 `/api/batches` 端到端实测覆盖。**建议后续补 `vitest` 基座**并将 @b1/@b2/@b4 等纯前端守卫改成单测（非本 MF 范围，记 TASKS 待办）。
- `initialParams` / `buildPayload` 在 ToolConsole 与 BatchConsole 各一份（~25 行）。按「rule of three」<3 调用方暂未抽公共模块，属可接受重复；若第三处出现再抽 `form.ts`。

### Verdict
- [x] APPROVED
