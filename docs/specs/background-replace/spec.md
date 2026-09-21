# 换背景（background-replace）— Spec

2026-09-20 | 首个 MVP 功能

## Problem
电商卖家上传商品图后常需换背景（纯色/场景/实拍），但现有工具（即梦/Midjourney 类）是**整张重生成**——产品本身会被 AI 重新"画"一遍，导致变形、不像原产品、边缘有 AI 痕迹。用户对象原话："AI 生成的图总达不到想要的效果，想达到美工的效果，指哪打哪，其他不变，看不出是 AI。"

## Goal
用户上传图 + 选/描述目标背景 + （可选）框选区，AI **只替换背景区域**，原产品像素 100% 保留，输出可进画布对比/精修，肉眼难辨 AI 痕迹。

## Success criteria (verifiable)
- 上传商品图 → 自动/手动得到背景选区 mask（归一化 [0,1]）
- 提交换背景 → 返回 task_id，SSE 实时进度
- 结果图：产品区与原图 diff 低于阈值（产品不变），仅背景区变化
- 结果可前后对比滑杆查看，可导出 PNG（原分辨率）
- 生成失败明确报错 + 可重试，不静默降级

## Decisions
- **D1 默认模型用 FLUX.1 Fill**：美工级 inpaint，质量优先；DashScope 通义万相作低成本备选。两者经 `ImageProvider` 注册表一行切换（Strategy）。
- **D2 去痕策略**：优先"真实背景素材图 + inpaint 条件"合成（比纯文生更无痕），再对生成区做 Poisson 无缝融合 + 光照/色温匹配。
- **D3 原图不可变**：底图层只读；AI 结果作为独立 Konva Layer，用户可在结果层做确定性精修（羽化/透明度/调色），底图不动。
- **D4 栈**：后端 FastAPI + 队列（GPU 工作不入请求线程）；前端 react-konva 画布 + 对比滑杆。
- **D5 边界处理**：选区为空 = 整图为背景区；用户自定义笔刷 mask 可覆盖自动分割。

## Out of scope
- 局部改色（recolor）、去杂物（remove-object）、抠图（matting）——后续独立功能
- 批量引擎、多尺寸导出打包——Phase 3
- 账号/云存储/订阅计费——Phase 4 变现层
- 移动端优化（桌面优先）

## Open questions
- OQ1 MVP 默认模型定哪家？（成本/质量/国内可达性）→ 倾向 FLUX.1 Fill，需确认 API Key 来源
- OQ2 背景素材库：内置少量实拍场景图 + 用户上传，还是纯文生？
- OQ3 SAM2 自动区分"产品/背景"的准确率是否满足电商图（复杂背景/透明商品）？不足时退回手动笔刷为主。

## Design notes
- MF1（选区）：SAM2 封装为单调用点，暂不需 Strategy（仅一个分割实现）；前端 overlay 为 Konva Layer。
- MF2（重绘）：**Strategy** — `ImageProvider` 注册表路由 FLUX Fill / SDXL-Inpaint / DashScope；LangGraph `StateGraph` 单步计划（预留多步扩展）。
- MF3（融合/对比/导出）：cv2 操作流水线（seamlessClone + 色彩匹配），无额外抽象。
