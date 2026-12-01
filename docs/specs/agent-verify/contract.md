# agent-verify — 契约（模式 B）

目标：ToolSpec 一处定义供前端/服务端/Agent 共用；执行前 plan→verify，杜绝非法计划。

## 场景
- @s1 `POST /api/agent/plan` 返回 steps 与 `requires_confirmation`。
- @s2 `POST /api/agent/run` 校验 steps（工具存在、参数类型/必填/enum 白名单、依赖下标、无环、≤8 步）；多步需 `confirmed=true`。
- @s3 `run()` 用显式 steps 执行时同样过闸；规则 planner 产出的单步/多步视为用户已确认（既有行为保持）。
- @s4 新工具 `replace_region` 按 ToolSpec 注册，参数 `rect` 接受字符串或 4 元数组，`strength` 生效。

## 边界
- @b1 未知工具/参数类型错/缺必填/enum 越界 → 400（API）或 ValueError（内部）。
- @b2 前端按 `GET /api/tools` 的 `describe()` 生成表单，不硬编码工具参数。

## 测试
`backend/tests/test_plan_verify.py` 5 例、`test_replace_region.py` 4 例。
