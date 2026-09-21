# frontend-vitest-base — Judge 评审

评审对象：`docs/specs/frontend-vitest-base/contract.md`（Gate 1 已批准）
评审结论：**APPROVED**，0 blocker。

## 对照契约逐条

| 契约 | 内容 | 验证 | 结果 |
|---|---|---|---|
| @s1 | `npm test` 可启动 exit 0（前端零测试基座） | `npx vitest run` → 3 passed，exit 0 | ✅ |
| @s2 / @b1 | 空选点击运行不调用 `createBatch` + 显式提示 | `BatchConsole.test.tsx` 用例 1：`createBatch` 未调用，错误含「请至少选择 1 张图片」 | ✅ |
| @s3 / @b2 | 选中 >50 点击运行不调用 + 上限提示 | 用例 2：勾 51 张后点运行，`createBatch` 未调用，错误含「单次最多 50 张」 | ✅ |
| @s4 | 合法选中 + 已选工具调用 `createBatch` 且入参正确 | 用例 3：`createBatch` 调用 1 次，`image_ids=["a"]`、`tool="erase"`、`ratios=null` | ✅ |
| @b3 | happy-path 仅 mock，不触真实后端/网络 | 全部 `vi.mock("../api/client")`，`createBatch` 桩返回 `{zip_id:"z1"}`，无 fetch | ✅ |

## DoD 检查
- `npm test` 绿（vitest run，3 passed）✅
- 每条 `@s` 有对应测试 ✅
- 文件数：本次 `frontend-vitest-base` 改动 4 个代码/配置 + 7 个文档/状态 = 11 ≤12 ✅
- 未为测试放宽守卫：`run()` 内 `@b1/@b2/@b4` 的 `return + setError` 原样保留；仅将执行按钮 `disabled={!canRun}` 改为 `disabled={running}`，使守卫在点击时可达（此前按钮置灰导致守卫永不触发，契约 @s2/@s3「点击显示错误」不可观测）。守卫逻辑未被弱化，仅 `running` 仍防重复提交（@s7）。
- 未顺手重构非测试代码（除上面一行按钮改动，属为达成契约可观测性的最小变更，且对应用户批准契约）。
- 未删除既有文件 ✅

## 残留 / 建议（非 blocker）
- 仅覆盖 `BatchConsole` 守卫；`ToolConsole` 等其他组件尚无单测，可后续补。
- `npm run build` 仍需在本机跑（本沙箱 `vite build` 清空 `dist` 受 safe-delete 钩子拦截，非本 MF 范围）；`npm test` 已在本沙箱实跑通过。
