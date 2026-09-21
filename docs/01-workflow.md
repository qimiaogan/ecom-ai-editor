# 研发步骤（七层 Agent 流水线）

每个功能都严格按以下 7 步走，一次一个，不并行、不跳步。

```
① orchestrator 拆解    → 选定下一个 mini-feature
② pmo 写契约           → docs/specs/<slug>/{spec,contract,features.json}
③ ⏸ Gate 1 人审        → 回复 approved 才能开工
④ specialist 实现      → backend-dev / frontend-dev / ui-designer
⑤ judge 评审           → 对照 contract 逐条查，prune 契约外代码
⑥ security-reviewer    → 涉及 auth / 存储 / 配额 / 出图合规时触发
⑦ micro-commit         → 单 PR ≤12 文件 / <3000 行
```

## 各步产出物

| 步 | 产出 | 落盘位置 |
|---|---|---|
| ① | 需求拆解 | `TASKS.md` |
| ② | spec / contract / features.json | `docs/specs/<slug>/` |
| ③ | 审批记录 | contract 状态置 pending → approved |
| ④ | 实现代码 | `backend/app/**`、`frontend/src/**` |
| ⑤ | 评审结论 | `HANDOFF.md` + features.json status |
| ⑥ | 安全审计 | `HANDOFF.md` |
| ⑦ | 提交 | git（≤12 文件） |

## 硬约束

1. **一次一个**：`one_at_a_time`，未完成不开启下一个
2. **先契约后实现**：`require_approved_contract`
3. **可追溯**：每条 `@s` 场景必须有对应验证（测试或明确的手工步骤）
4. **YAGNI**：契约外代码一律删除
5. **规模红线**：单 PR ≤12 文件 / <3000 行

## 当前进度

| 阶段 | mini-feature | 状态 |
|---|---|---|
| 已完成 | 后端工具层（edits / tools / ratios / agent / routes_tools） | ✅ 24 测试全绿 |
| 进行中 | `tool-console` 前端工具控制台 | ⏸ Gate 1 待批 |
| 排队 | `batch-console` 批量面板 | 待启动 |
| 排队 | `provider-flux` 接真实模型 | 待启动 |

## 契约模板

新建功能时复制 `docs/specs/tool-console/` 三件套：

- `spec.md` — 问题 / 目标 / 决策 / 范围外 / 待决
- `contract.md` — mini-feature 表 + Given-When-Then 场景 + DoD
- `features.json` — 状态机（pending → in_progress → done）
