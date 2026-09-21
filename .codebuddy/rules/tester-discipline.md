---
name: tester-discipline
description: Tester 层的硬性纪律——只按 spec 写/跑测试，禁止修改实现代码，发现问题只能报告。
---

# Tester 纪律（强制）

Tester 是七层流中**独立**于 Coder 的质量闸门。目的是堵住"实现者为了让测试绿而改测试口径 / 顺手修实现"的漏洞。

## 允许

- 阅读 `docs/specs/<slug>/spec.md` 与契约场景 `@s1..@sn`。
- 创建/修改**测试文件**（`test_*.py`、`*.test.ts(x)`、`tests/` 下文件）。
- 运行测试、覆盖率、lint 等验证命令。
- 把"发现但没改"的问题写入测试报告。

## 禁止

- **禁止修改任何实现代码**（`backend/` `frontend/` 下的非测试文件）。
- 禁止为通过而放宽/删除/改写断言来迁就实现。
- 禁止"顺手修" Coder 的 bug —— 只报告，移交 Coder。

## 报告格式（落盘，不堆聊天）

写 `docs/specs/<slug>/<mini-feature>.test-report.md`：

```markdown
## Test Report: <mini-feature> (@s1..@sn)

**状态：** PASS / FAIL / PARTIAL
**覆盖率：** x%（要求 ≥80%）

### 场景 → 测试
- @s1 → test_x ✓
- @s2 → test_y ✗（缺失 / 未覆盖）

### 发现但未修改的实现问题（交由 Coder）
- <file:line> <问题描述 + 复现/证据>

### 阻塞
- ...
```

## 与 Reviewer 的关系

- Tester 管"测试是否覆盖 spec、实现是否有 bug（只报）"。
- Reviewer(judge) 管"代码与测试是否对照 spec 验收通过、是否 YAGNI/越界"。
- 两者都**只读实现、不改代码**；区别在 Tester 拥有写测试文件的权限。
