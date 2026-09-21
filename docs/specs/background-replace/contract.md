# 换背景（background-replace）— Contract

> 用户批准本契约（Gate 1）后，orchestrator 才派 specialist 实现。每个 mini-feature 一个 typed 分支，PR ≤12 文件 / <3000 行。

## mini-feature 1：background-select  (@s1..@s4)

- @s1 Given 用户已上传一张商品图，When 调用 `POST /api/v1/select`（action=auto），Then 返回背景区域的归一化 mask（坐标 [0,1]）与低分辨率预览图 URL。
- @s2 Given 自动 mask 不精确，When 用户在画布用画笔加/减选区并再次提交（带 `custom_mask`），Then 后端以用户 mask 为准返回确认预览。
- @s3 Given 用户提交的 mask 越界或非 [0,1] 归一化或格式非法，When 后端校验，Then 返回 422 并说明字段。
- @s4 Given 用户未提供任何选区（想整张换背景），When 提交 edit 请求且 mask 为空，Then 系统默认整图为背景区域执行。

## mini-feature 2：background-fill  (@s1..@s5)

- @s1 Given 已选背景区域 + 目标背景（描述或素材图），When 调用 `POST /api/v1/edit`（action=replace_background），Then 立即返回 `202` 与 `task_id`，不阻塞请求线程。
- @s2 Given 任务已入队，When 客户端连接 `GET /api/v1/tasks/{task_id}/events`（SSE），Then 依次收到 `planning → generating → fusing → done` 进度事件（含百分比）。
- @s3 Given 生成完成，When 后端比对结果图与原图产品区，Then 产品区像素 diff（结构相似度）低于阈值（产品不变），仅背景区变化；否则标记 `quality_warn`。
- @s4 Given 用户提供了参考背景图，When 调用 edit，Then Provider 以该图作 inpaint 条件（非纯文生），优先"实拍合成"去痕。
- @s5 Given 生成失败（模型 5xx / 超时 / 队列耗尽），When 任务状态更新，Then SSE 推 `error` 事件并附原因，前端展示重试入口；**绝不静默降级**继续返回半成品。

## mini-feature 3：seamless-fuse  (@s1..@s4)

- @s1 Given 生成图与原图，When 后端执行融合步骤，Then 对背景区做 Poisson 无缝融合（`cv2.seamlessClone`）+ 光照/色温匹配，输出融合图写回任务结果。
- @s2 Given 融合完成，When 前端加载结果，Then 提供前后对比滑杆组件，拖动可在原图与结果间切换查看。
- @s3 Given 用户满意，When 点击导出，Then `GET /api/v1/tasks/{task_id}/export` 返回原分辨率 PNG（可选水印占位参数）。
- @s4 Given 用户不满意边缘，When 在画布对结果层做羽化/透明度微调，Then 改动只作用于结果 Konva Layer，底图 Layer 不变。

## 跨 mini-feature 约束
- 所有图像坐标归一化 [0,1]，随分辨率映射，避免错位。
- 原图存 MinIO，object key 校验防遍历；结果图与用户同归属（ownership 检查，防 IDOR）。
- 模型 API Key 仅 env，不进日志/响应。
