# frontend-vitest-base — Contract

> 用户批准本契约（Gate 1）后，orchestrator 才派 frontend-dev 实现。每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。
> 边界情况为一等公民：以下 @b1–@b3 必须全部有测试与明确断言。

状态：done（Gate 1 已批准；judge @s1–@s4 + @b1–@b3 全过，security 0 issue）

## mini-feature: vitest-base（@s1..@s4）

- @s1 Given vitest 配置（`vitest` + `@testing-library/react` + `jsdom`）就绪, When 运行 `npm test` / `vitest run`, Then 测试套件可执行并 exit 0（基座可用）
- @s2 Given 图库有图但 `selectedIds` 为空, When 点击「批量执行」, Then 不调用 `api.createBatch` 且显示「请至少选择 1 张图片」
- @s3 Given `selectedIds.size > 50`, When 点击「批量执行」, Then 不调用 `api.createBatch` 且显示「单次最多 50 张，已选 N」
- @s4 Given `1 ≤ selectedIds.size ≤ 50` 且已选工具 `current`, When 点击「批量执行」, Then 调用 `api.createBatch`（mock 断言入参 `image_ids/tool/params/ratios`）并进入 `running` 态

## 边界（@b1–@b3，一等公民）

- @b1 空选拦截（=@s2）：`run()` 在 `selectedIds.size===0` 直接 return + 设错误，**绝不**发起请求
- @b2 超量拦截（=@s3）：`selectedIds.size > MAX_BATCH(50)` 直接 return + 设错误，绝不发起请求
- @b3 happy-path 仅以 mock `api` 验证：测试不触真实后端 / 不依赖网络；`createBatch` 桩返回 `{zip_id:"z1"}`

## 禁止（Guardrails 红线）
- 不许为了测试通过而放宽/改写守卫逻辑（@b1/@b2 的 return + setError 必须保留）。
- 不许顺手重构 BatchConsole 非测试相关代码（diff 1:1 到本 MF）。
- 不许删除既有文件。

## 验收（DoD）
- `npm test` 绿（vitest run，含 @s2/@s3/@s4 三例）；本沙箱若缺 vitest 依赖无法本地跑，须在用户本机 `npm i && npm test` 验证，并在交付说明中显式标注。
- judge 评审：每条 @s 有对应测试，无 blocker。
- frontend-dev 不碰后端；commit ≤12 文件，走 flat typed 分支（本仓库斜杠分支名无法建 loose ref，沿用 plumbing/ff master）。
