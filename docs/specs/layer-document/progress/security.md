# security-reviewer 闭环（08/09/10）

| 发现 | 处置 |
|---|---|
| S1 快照绕过 revision 并发保护 | `SnapshotIn` 加 `revision`；带 layers 时必须提供，否则 409；`snapshot_layers` 在行锁内比对；未带 layers 时从服务端文档派生（只追加结果层） |
| S2 工具执行信任客户端 layers、锁定层可绕过 | `routes_tools.run_tool` 在归属校验后从 `get_layer_document` 注入权威 layers，忽略客户端自报；`intersect_layers` 的生产接线生效 |
| S3 snapshot 无上限（A04） | `layers` 上限 100；`result_id` 上限 64；每图快照保留 200 份，旧快照裁剪 |
| D 前端 dev 依赖 CVE | 生产 bundle 不含；`npm audit` 报 vitest/vite dev 工具链漏洞，属既有依赖，已登记 TASKS.md 下轮升级；本轮不动 lockfile（外科手术式改动） |

确认无问题：新增端点均有 JWT + owner fail-closed；agent plan/run 不执行工具不调模型，不构成配额绕过；无密钥/堆栈回显。
