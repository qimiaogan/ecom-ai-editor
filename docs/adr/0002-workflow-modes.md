# ADR-0002 开发流两轨：七层流（重 spec）+ TDD 两阶段（小任务）

- **决定**：**两轨并存**。大架构/跨模块/新功能走七层流（`.codebuddy/rules/workflow.md`，重 spec + Gate 1 批准门保留）；小任务/bug 走 `feature`/`fix` 技能的 TDD 两阶段，全自治。
- **否掉了什么**：
  - ① 纯七层流（文档先行 + 每任务批准，太慢、确认点错位）；
  - ② 纯 TDD 替换（大改动无 spec 兜底，风险高）。
- **确认边界**：统一收窄到 merge/push + 破坏性操作；模式 B 去掉"动手前批准"，中间全放行（见 `AGENTS.md` 工作模式与确认边界）。
- **七层角色**：orchestrator / pmo / backend-dev / frontend-dev / ui-designer / judge / security-reviewer（详见 `.codebuddy/agents/`）。其中 4 个栈无关层通用，3 个 specialist 按本栈（Python/React-Konva）实现。
