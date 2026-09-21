# contract.md — 批量面板（batch-console）

Gate 1 审批对象。批准后由 frontend-dev（协同 ui-designer）实现，judge 对照本文档评审。

> ✅ **Gate 1 已批准**（2026-09-21）：用户指令「我同意走 Gate 1 / 明确边界情况」视为批准，进入 frontend-dev 实现阶段。

## mini-feature 清单

| id | name | 场景 | 文件上限 | 行数上限 |
|---|---|---|---|---|
| 1 | `batch-console` | @s1–@s7 + @b1–@b9 | 12 | 3000 |

## 核心场景（Given / When / Then）

**@s1 批量工具清单来自后端**
- Given 已登录且后端注册了 6 工具
- When 打开批量面板
- Then 工具 / 参数清单与 `GET /api/tools` 一致（复用 `listTools`，不另写一份）

**@s2 表单按参数元信息自动生成**
- Given 选中工具 `recolor`（含 `target_color: str` / `strength: float`）
- When 面板渲染参数区
- Then 复用 `ParamField` 按 `param.type` 渲染控件，前端**不硬编码**任何工具专属表单

**@s3 多选图片 + 批量执行**
- Given 已在图库勾选 N 张图（N≥1）并选好工具与参数
- When 点击「批量执行」
- Then `POST /api/batches {image_ids, tool, params}` 返回 `zip_id`，面板显示「已完成，可下载」

**@s4 多尺寸交付**
- Given 勾选了投放尺寸（如 1:1, 3:4）
- When 批量执行
- Then 返回 `results` 每项 `sizes` 非空，ZIP 内含 `<id前8>/<ratio>.png`

**@s5 下载 ZIP**
- Given 已得到 `zip_id`
- When 点击「下载 ZIP」
- Then `GET /api/batches/{zip_id}/download` 返回 `application/zip`，浏览器下载

**@s6 默认值来自后端**
- Given 工具参数后端定义了 `default`
- When 表单初始化
- Then 控件初值 = 后端 `default`（复用 `initialParams`）

**@s7 执行期间防重复提交**
- Given 选中 `queued=true` 工具（如 `background_replace`）或批量图较多
- When 点击批量执行
- Then 按钮进入 loading 且禁用，完成后恢复

## 边界情况（用户明确要求「明确边界情况」）

**@b1 空选拦截**
- Given 未勾选任何图片
- When 点击批量执行
- Then 前端拦截，提示「请至少选择 1 张图片」，**不发起请求**

**@b2 超量拦截**
- Given 勾选图片数 > `MAX_BATCH`（默认 50）
- When 渲染 / 提交
- Then 提交按钮禁用或提示「单次最多 50 张，已选 N」，**不发起请求**

**@b3 含非法 image_id → 整批失败显式提示**
- Given 批量中某 `image_id` 在后端不存在（当前后端 all-or-nothing 语义）
- When 执行
- Then 后端返回 404，前端捕获并提示「批量失败：第 k 张图无效（image_id 不存在）」，保留已选列表，**不静默**

**@b4 工具未选拦截**
- Given `tool` 为空
- When 点击批量执行
- Then 前端拦截，提示「请选择工具」

**@b5 ratios 仅发合法常量**
- Given 用户勾选了投放尺寸
- When 提交
- Then 只发送后端支持的 ratio 常量（1:1 / 3:4 / 4:5 / 9:16 / 16:9）；未勾选时 `ratios=null`（后端仅出单图）

**@b6 下载过期 / 缺失**
- Given `zip_id` 已过期或不存在
- When 点击下载
- Then 后端 404，前端提示「结果已过期，请重新批量」

**@b7 ZIP 内文件名前缀碰撞（已知限制）**
- Given 两张不同 `image_id` 前 8 位 hex 相同
- When 打包
- Then 后端用 `iid[:8]` 作为目录名，可能覆盖；契约记录为**已知限制**，前端不处理，文档注明（碰撞概率 ≈ 1/4e15）

**@b8 部分失败不支持（语义明确）**
- Given 批量中某张图工具执行报错
- When 执行
- Then 当前后端 all-or-nothing：整批 502，前端提示「批量失败：<错误>」，**不假装成功**

**@b9 网络 / 服务端错误**
- Given 请求超时或服务 5xx
- When 执行或下载
- Then 前端捕获错误并提示，不卡死、不静默

## 设计约束（judge 据此 prune）

- 新增 `BatchConsole.tsx`：图库多选 + 工具选择 + 参数表单（复用 `ParamField`）+ `ratios` 多选 + 执行 + 下载
- `client.ts` 增加 `createBatch` / `batchDownloadUrl`；`types.ts` 增加 `BatchIn` / `BatchOut`
- `App.tsx` 维护 `images[]` 数组（上传追加、缩略图条选 active），`BatchConsole` 收 `images` 做多选
- **不新增依赖**；**不修改后端**；本 MF 纯前端
- 投放尺寸为前端产品常量，非工具专属表单
- 契约外功能一律不做

## DoD

- @s1–@s7 + @b1–@b9 逐条可验证（前端构建 + 后端 `/api/batches` 实测）
- `npm run build` 通过
- 无硬编码工具专属表单；未改后端；新增依赖 0
- 单 PR ≤12 文件 / <3000 行
