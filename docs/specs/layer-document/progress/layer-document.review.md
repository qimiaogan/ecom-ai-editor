# 08/09/10 评审闭环（judge）

judge CHANGES REQUESTED → 处置：

| # | 问题 | 处置 |
|---|---|---|
| 契约缺失 | 无 08/09/10 契约 | 已补 `layer-document/contract.md`、`eval/contract.md`、`agent-verify/contract.md` |
| master 编码/24 文件 | 分支与提交粒度 | 已切 `feature/agent-layer-eval`；分 4 笔提交，每笔 ≤12 文件 |
| revision 丢失更新 | `update_layer_document/snapshot/_jump_history` 无行锁 | 三处均加 `with_for_update()` |
| intersect_mask 无生产调用 | helper 空转 | 新增 `intersect_layers()`，已接入 `_build_mask`；隐藏/锁定图层从 mask 剔除 |
| 前端 snapshot hollow | 工具产出不拍快照 | `App.onToolResult` 调 `api.snapshotLayers(activeId, id, layers)` |
| plan→verify 绕过 | `run` 写死 confirmed=True | 改为显式 steps 多步需 confirmed；API `/api/agent/run` 按 body.confirmed 校验 |
| 参数校验弱 | 跳过 required/options，float 接受 bool | 补必填/enum 白名单/类型严格校验 |
| rect 类型矛盾 | str 声明 + list 解析 | handler 兼容 str/list；strength 生效（Image.blend） |
| eval 退化 | 两张全白同图 | 换成含主体（1681 蓝块）的白底图并加非退化断言 |
| 安全评审缺失 | 新端点需 security-reviewer | 已执行（见同目录 security.md） |

未闭环（如实记录）：
- 前端 409 冲突提示仍 `.catch(() => undefined)` 静默，已知 nit；下轮补 toast。
- `intersect_layers` 当前仅按“是否有可编辑图层”整图开关，未做逐层 mask 像素级交集（后续图层效果落地时补）。

最终验证：pytest 179 passed / 1 skipped；vitest 28 passed；npm run lint 全绿；build 通过；CDP 三断点 pass=true。
