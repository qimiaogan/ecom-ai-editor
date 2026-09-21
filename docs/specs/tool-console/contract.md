# contract.md — 工具控制台（tool-console）

Gate 1 审批对象。批准后由 frontend-dev 实现，judge 对照本文档评审。

> ✅ **Gate 1 已批准**（2026-09-21）：用户指令「继续完成未完成的任务」视为批准，进入 frontend-dev 实现阶段。

## mini-feature 清单

| id | name | 场景 | 文件上限 | 行数上限 |
|---|---|---|---|---|
| 1 | `tool-console` | @s1–@s7 | 12 | 3000 |

## 场景（Given / When / Then）

**@s1 工具清单来自后端**
- Given 已登录且后端注册了 6 个工具
- When 打开工作台
- Then 面板列出全部工具，每项含 `name / label / description / category`，且数量与 `GET /api/tools` 一致

**@s2 表单按参数元信息自动生成**
- Given 选中工具 `recolor`（含 `target_color: str`、`strength: float`）
- When 面板渲染
- Then 出现对应控件：`str`→输入框、`float`→滑块、`bool`→开关、`enum`→下拉；
  控件类型由后端 `type` 决定，前端不硬编码任何工具专属表单

**@s3 执行并在画布显示结果**
- Given 已上传图片且选好工具与参数
- When 点击执行
- Then 请求 `POST /api/tools/{name}/run`，返回 `result_id`，画布显示结果图

**@s4 耗时工具显示进度并防重复提交**
- Given 选中 `queued=true` 的工具（如 `background_replace`）
- When 点击执行
- Then 按钮进入 loading 且禁用；完成后恢复

**@s5 失败显式提示且保留原图**
- Given 参数非法或后端报错
- When 执行失败
- Then 显示后端返回的错误信息，画布保留执行前的图，不静默降级、不留空白

**@s6 结果可导出**
- Given 已得到结果
- When 点击导出
- Then 下载得到 PNG（`GET /api/export/{result_id}`）

**@s7 默认值来自后端**
- Given 工具参数在后端定义了 `default`
- When 表单初始化
- Then 控件初值等于后端 `default`，前端不重复定义默认值

## 设计约束（judge 据此 prune）

- 一个组件 `ToolConsole.tsx` 承载清单 + 表单 + 执行；参数控件抽 `ParamField.tsx`
- 不新增依赖（不引入 antd / 状态库 / 表单库）
- 不修改后端代码；本 MF 纯前端
- 契约外功能一律不做

## DoD

- 7 条场景逐条可验证
- `npm run build` 通过（或 vite 编译无错）
- 无硬编码工具专属表单
- 单 PR ≤12 文件 / <3000 行
