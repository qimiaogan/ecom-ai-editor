# PROJECT_STATE

更新时间：2026-09-21

## 项目目录
`E:\project\ecom-ai-editor`（唯一项目目录）

## 当前状态
- 后端服务运行中：http://127.0.0.1:8000（health ok，provider=mock）
- 前端：http://127.0.0.1:5173（`npm run build` 通过，21 modules）
- 测试：**57 passed**（`test_tools.py` 24 + `test_provider_flux.py` 12 + `test_security_hardening.py` 8 + `test_bg_asset_library.py` 13）
- 端到端：工具清单 / 单图执行 / 批量×多尺寸 ZIP / 失败与过期显式报错 均通过
- 前端功能 `tool-console`：Gate 1 已批准，judge 7 条场景全过
- 前端功能 `batch-console`：Gate 1 已批准，judge 16 条（@s1–@s7 + @b1–@b9）全过，纯前端复用 `POST /api/batches`
- 后端功能 `provider-flux`：Gate 1 已批准，judge @s1–@s8 + @b1–@b7 全过，security 0 moderate；接 FLUX Fill / 通义万相真实模型（默认仍 `FORCE_MOCK=true`）
- 后端安全加固 `backend-security-hardening`：模式 B 全自治，闭合 HANDOFF ⑥ 三个 moderate（M1 所有权 / M2 错误脱敏 / M3 批量与 ZIP 上限），judge + security 双审 0 blocker / 0 moderate
- 前端测试基座 `frontend-vitest-base`：Gate 1 已批准，judge @s1–@s4 + @b1–@b3 全过，security 0 issue；`npm test` 实跑 3 passed（BatchConsole 守卫单测）
- 背景素材库 `bg-asset-library`：Gate 1 已批准，judge 13 条（@s1–@s6 + @b1–@b7）全过，security 0 moderate；新增素材上传/列举/删除端点 + `background_replace` 双模式（prompt/素材）+ owner 隔离，默认 `FORCE_MOCK=true` 下素材模式离线可跑

## 已具备能力
- 图像算子 `app/edits/pixels.py`：缩放裁切、亮度对比饱和色温、合成
- 选区 `app/edits/mask.py` + `segment.py`：笔刷、羽化、膨胀、自动背景、点选
- **去痕 `app/edits/fusion.py`**：Poisson 无缝融合 + 光照色温匹配 + 颗粒匹配
- 投放尺寸 `app/ratios.py`：1:1 / 3:4 / 4:5 / 9:16 / 16:9
- 工具层 `app/tools/`：换背景、SKU 多色、去杂物、抠图、调色、多尺寸交付
- 编排 `app/agent/graph.py`：自然语言 → 工具序列
- 接口 `app/api/routes_tools.py`：工具清单、单图执行、批量 ZIP 下载
- 背景素材库 `app/api/routes_assets.py` + `store.list_assets`：上传/列举/删除 + owner 隔离；`background_replace` 支持 `bg_asset_id` 素材模式（不调模型，走 deai 融合）
- 存储/鉴权 `app/core/`：MinIO + PG + Redis + JWT

## 中间件（复用公共栈 D:\infra，不自建不拉镜像）
- postgres `ecom` 库（5433）✅
- redis（6379）✅
- minio 桶 `ecom-ai-editor`（9000）✅
- compose 以 `external: true` 加入网络 `infra`

## 下一步
1. 真实素材库效果校准（素材库已建，待真图调优 deai 参数；provider-flux 已接模型）
2. 配额 / 订阅 / 计费
3. 撤销重做 / 会话历史 / 审计
4. 文生图 / 营销图（对标 ai-picture-editor，仍缺的能力）

## 待办 / 风险
- 协议：参考项目无 LICENSE，商用前需落实授权或重写高风险模块
- 前端当前用原生元素（网络受限未装 antd），后续可恢复
- **mock 模式**：当前所有工具走 mock Provider，无真实 AI 推理；这是与 ai-picture-editor 的最大能力差距
