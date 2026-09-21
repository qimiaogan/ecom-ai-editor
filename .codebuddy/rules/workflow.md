---
name: workflow
description: RetouchBench 七层开发流（Planner→Coder→Tester→Reviewer）+ 会话协议。所有开发任务必须遵守。
---

# RetouchBench 七层开发流

> **本文件 = 模式 A（大架构/跨模块/新功能）**。小任务/bug 走 `.codebuddy/skills/feature/` 与 `.fix/` 的 TDD 两阶段（模式 B，全自治，免 spec 批准门）。两种模式与确认边界见 `AGENTS.md`。

# 七层开发流（Spec-Driven）

> 七层角色定义在 `.codebuddy/agents/`：orchestrator / pmo / backend-dev / frontend-dev / ui-designer / judge / security-reviewer。子智能体无法互相 spawn，故由主会话在单次会话内**切换"帽子"**兑现，并通过**落盘工件**保证交接。

## 硬边界

| 层 | 帽子 | 允许 | 禁止 |
|---|---|---|---|
| **Planner (pmo)** | 只读规划 | 读代码/文档，产出 `docs/specs/<slug>/spec.md` + `contract.md` + `features.json` | 写实现或测试代码 |
| **Coder (backend/frontend-dev)** | 实现 | 按 spec 改 `backend/` `frontend/` 实现 | 改测试文件（测试归 Tester） |
| **Tester** | 测试 | 按 spec 写/跑测试，报告问题 | **改实现代码**；只能报告 |
| **Reviewer (judge)** | 评审 | 看 diff，提意见，写裁决文件 | 改任何代码 |

- 涉及 auth/权限/数据暴露/外部输入的改动，**必须**额外过 `security-reviewer`。
- 现有 `.codebuddy/agents/` 各文件是各帽子的详细定义，本规则与其一致。

## 流程与 Gate

```
pending
  → [pmo]           对话 → spec.md ; 提炼 → contract.md ; 拆分 → features.json
  → ⏸ GATE 1: 人工批准 contract
  → in_progress (一次一个 mini-feature)
     → ⏸ GATE 2 (仅 TDD): 实现者写失败测试 → 人工批准
     → [backend-dev | frontend-dev | ui-designer] 实现到绿
     → [judge]           对照 contract 评审
     → [security-reviewer] 若涉及 auth/权限/数据
     → micro-commit 到 typed 分支（绝不 master），标记完成
  → done
```

- **Gate 1（contract 批准）不可跳过**：未批准前 Coder 不动手。
- 若走 TDD：Tester 先写失败测试 → ⏸ Gate 2 人工批准 → Coder 实现到绿。
- **反电话规则（Anti-telephone）**：每层把产出**写文件**到 `docs/specs/<slug>/`，只回一行引用；内容落盘，不堆聊天。
- 分支规范：每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。

## 会话协议（每次开发会话）

1. **开始**：只读 `HANDOFF.md` + `PROJECT_STATE.md` + `TASKS.md`，**不要**读全部文档。
2. **动手前（见 `guardrails.md`）**：先给 plan——列出**允许改动的文件白名单** + 每处改动的理由，用户点头再动；白名单外的文件一律先问。复杂改动用 worktree，且**改前先 commit 干净基线**。
3. **结束**：更新 `HANDOFF.md` 与 `TASKS.md`，再 commit。

## 风格与纪律

- 全员遵循 `.codebuddy/rules/backend-style.md` / `frontend-style.md` / `principles.md`。
- 测试为强制项：覆盖率 ≥80%，每个 spec 场景 `@s1..@sn` 必须有对应测试，测试真打中代码路径（见 `tester-discipline.md`）。
