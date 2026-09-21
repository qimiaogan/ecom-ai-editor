---
name: testing
description: 测试纪律——测试对着 spec 写、bug 回归锁、改完跑全量、typecheck+lint 第一道闸、测试/实现两阶段分离。硬纪律，AI 不得静默绕过。
---

# 测试纪律

## 1. 测试对着 spec 写，不对着代码写

- 理想顺序：**写 spec → 写测试（全红）→ 写实现（变绿）**。
- 测试验证契约场景 `@s1..@sn`（`docs/specs/<slug>/contract.md`），不是"现在代码长什么样"。
- 详见 `.codebuddy/rules/tester-discipline.md`。

## 2. Bug 回归锁（修一个 bug，先锁一条测试）

- 每修一个 bug：**先加一条能复现该 bug 的测试**，确认它红，再动手修。
- 修完后这条测试**必须过**，且**永远留在测试套件里**。
- 不允许"顺手修了 bug 但没留测试"。

## 3. 改完跑全量测试，不是只跑相关的

- 每次改动结束跑**全量**测试：后端 `pytest`（含 async），前端 `vitest` + `npm run build`（含 tsc）。
- 局部绿 ≠ 全量绿。回归往往来自你以为无关的牵连。

## 4. 类型 + lint 是第一道闸

- 低级错误轮不到测试：先过 `ruff` / `tsc` / `npm run lint`，再谈单测。
- 对应 `principles.md` DoD 的 Format → Lint/Typecheck → Unit tests 顺序。

## 5. 测试与实现分两个阶段（测试阶段禁改实现）

- Tester 阶段只写/跑测试，**禁止改实现代码**，发现问题只报告。
- Coder 阶段按 spec 实现，不改测试文件（测试归 Tester）。

## 与护栏的关系

"不删测试 / 不改测试来通过"是 `guardrails.md` 三条红线之一；本条"bug 回归锁"与"全量测试"是其补充。
