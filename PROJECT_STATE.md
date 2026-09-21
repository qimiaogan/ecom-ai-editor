# PROJECT_STATE

更新时间：2026-09-21

## 项目目录
`E:\project\ecom-ai-editor`（唯一项目目录）

## 当前状态
- 后端服务运行中：http://127.0.0.1:8000（health ok，provider=mock）
- 前端：http://127.0.0.1:5173（工具控制台已上线，`npm run build` 通过）
- 测试：**24 passed**（`backend/tests/test_tools.py`）
- 端到端：工具清单 / 单图执行 / 批量×多尺寸 ZIP 均通过
- 前端功能 `tool-console`：Gate 1 已批准，judge 7 条场景全过（清单/表单/执行/进度/失败/导出/默认值）

## 已具备能力
- 图像算子 `app/edits/pixels.py`：缩放裁切、亮度对比饱和色温、合成
- 选区 `app/edits/mask.py` + `segment.py`：笔刷、羽化、膨胀、自动背景、点选
- **去痕 `app/edits/fusion.py`**：Poisson 无缝融合 + 光照色温匹配 + 颗粒匹配
- 投放尺寸 `app/ratios.py`：1:1 / 3:4 / 4:5 / 9:16 / 16:9
- 工具层 `app/tools/`：换背景、SKU 多色、去杂物、抠图、调色、多尺寸交付
- 编排 `app/agent/graph.py`：自然语言 → 工具序列
- 接口 `app/api/routes_tools.py`：工具清单、单图执行、批量 ZIP 下载
- 存储/鉴权 `app/core/`：MinIO + PG + Redis + JWT

## 中间件（复用公共栈 D:\infra，不自建不拉镜像）
- postgres `ecom` 库（5433）✅
- redis（6379）✅
- minio 桶 `ecom-ai-editor`（9000）✅
- compose 以 `external: true` 加入网络 `infra`

## 下一步
1. 前端接入工具层与批量（P1）
2. 接 FLUX Fill / DashScope 真实模型（P2）
3. 真实素材库 + 去痕调优（P3）
4. 配额 / 订阅 / 计费（P4）

## 待办 / 风险
- 协议：参考项目无 LICENSE，商用前需落实授权或重写高风险模块
- 前端当前用原生元素（网络受限未装 antd），后续可恢复
