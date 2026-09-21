---
name: scripts
description: 脚本生命周期纪律（写死）——一次性脚本放 .agent/tmp/ 用完即删；复用脚本放 scripts/ 带 --help/docstring/测试；根目录禁止新增 *.py；测行为优先转 pytest/vitest；任务结束 git status 清理。
---

# 脚本生命周期纪律（写死）

不要禁止 AI 写脚本，**规定脚本的生死**：要么在 `.agent/tmp/` 用完即删，要么转正到 `scripts/` 并进测试。停在中间 = 仓库变乱。

## 1. 目录约定（写死）

- **`.agent/tmp/`**：一次性脚本，已加进 `.gitignore`，任务结束删除，不进版本库。
- **`scripts/`**：可复用脚本，必须提交，且自带 `--help`、docstring、测试。
- **`migrations/`**（alembic）：一次性迁移，文件名带序号 + 信息。
- **根目录禁止新增 `*.py`**：历史遗留勿动、勿新增；新脚本归位到 `scripts/` 或 `.agent/tmp/`。

## 2. 优先现成命令，必须写脚本时先定性

- 优先：`pytest` / `npm run lint` / `npm run typecheck` / `alembic` / docker compose 命令。
- 必须写脚本先判断：一次性 → `.agent/tmp/`；可复用 → `scripts/`，加 `--help`、docstring、测试。
- 脚本语言**优先项目主语言**（后端 Python / 前端 TS）。
- **任务完成前必须运行 `git status`**，清理临时脚本。DoD 含：无临时脚本残留（`.agent/tmp/` 为空或不存在）。

## 3. 标准入口（Makefile / justfile）

常用操作做成仓库根 `Makefile` 或 `justfile`：`test` / `lint` / `typecheck` / `dev` / `db` / `migrate` / `seed`。AI 就不会每次写新脚本。

## 4. 验证脚本转测试

为测一个行为而写脚本 → **改成 `pytest` / `vitest` 用例**，删除脚本。

## 5. 清理责任

- Agent 规则：任务结束跑 `git status --porcelain` 并汇报新增/未跟踪文件，确认 `.agent/tmp/` 无残留。
- pre-commit（`.pre-commit-config.yaml`）：查根目录 `*.py`、未跟踪临时脚本、`gitleaks` + `semgrep`。

## 6. 沙箱 / worktree

实验性/高风险改动优先 `git worktree` 或容器内跑，临时脚本写 `.agent/tmp/`，不污染主仓库。

## 7. 审查清单 + 权限降级

PR 里看到新脚本就问：一次性还是复用？复用有没有测试和文档？没有 → 拒绝。若 AI 反复在错误位置写脚本/留垃圾：降权限——只允许写 `backend/`、`frontend/`、`scripts/`（指定目录），禁止写根目录 `*.py`（除非 `.agent/tmp/`）。
