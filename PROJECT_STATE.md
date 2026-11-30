# PROJECT_STATE

更新时间：2026-11-30

## 项目目录
`E:\project\ecom-ai-editor`（唯一项目目录）

## 当前状态
- 后端服务：http://127.0.0.1:8000（health ok，provider=mock）；前端 http://127.0.0.1:5173（build 22 modules）
- 测试：后端 **94 passed**（含 P2 持久化 8 + 安全回归 3 + 生产护栏 4）、前端 vitest **15 passed**、脚本 pytest **4 passed**
- 真机视觉验证：`scripts/visual_check.mjs`（Chrome CDP 1440×900）`pass=true`、`errors=[]`；证据 `docs/evidence/visual-check-final.{json,png}`
- 端到端：登录 / 上传 / 单图执行 / 多图批量×多尺寸 ZIP / 失败与过期显式报错 均已验证
- P2：owner / quota / asset_meta 落 PG；`FOR UPDATE` 行锁 + `_QUOTA_LOCK` 进程锁；prod 配额故障 fail-closed
- P3：文生图无图执行、历史面板、素材元信息、SSE 四步进度（fetch + ReadableStream + JWT）、结果图 blob URL
- 安全整改：导出端点 IDOR → 统一 404；换背景同步/SSE 均计量配额并记审计；prod 默认密钥拒绝启动；CORS 可配
- P5：compose 资源上限（backend 2g/2cpu、frontend 256m/0.5cpu）、`scripts/deploy.ps1`、`docs/00-architecture.md`、`docs/10-infrastructure.md`

## 已具备能力
- 7 工具：换背景 / 局部改色 / 去杂物 / 抠图 / 调色 / 多尺寸交付 / 文生图（mock）
- 图像算子：缩放裁切、调色、笔刷/点选/羽化、Poisson 无缝融合去痕
- 投放尺寸：1:1 / 3:4 / 4:5 / 9:16 / 16:9；批量 ZIP 上限 50 张 / 20MB
- 存储：MinIO 字节 + PG 三表（owner/quota/asset_meta）+ 内存镜像降级（仅 dev）
- 鉴权：Bearer JWT；owner 统一 404；配额超额 429；失败默认关闭（prod）
- 审计：`/api/history` 与 `/api/results/{id}`；SSE 执行也进历史

## 中间件（复用公共栈 D:\infra，不自建不拉镜像）
- postgres `ecom` 库（5433）✅ / redis（6379）✅ / minio 桶 `ecom-ai-editor`（9000）✅
- compose 以 `external: true` 加入网络 `infra`

## 下一步
1. 真实模型实跑（FORCE_MOCK=false + Key；文生图真实 provider 未接）
2. 订阅/计费套餐（多档 quota_daily）
3. 图层系统 / 撤销重做
4. compose 真机部署验收（本轮仅配置校验）
5. 编辑历史落 PG；owner 严格模式 + 旧数据回填

## 待办 / 风险
- 协议：参考项目无 LICENSE，商用前需落实授权或重写高风险模块
- 前端用原生元素（网络受限未装 antd），后续可恢复
- mock 模式：真实推理需 Key；文生图真实 provider 未接
- DB 故障降级仅 dev 可用；生产 fail-closed（需保证 PG 可用）
- 编辑历史仍为进程内存，重启丢失；owner 写入失败时旧资源兼容放行，生产需回填并收紧
- compose 部署尚未真机验收；浏览器点击交互由单测覆盖，CDP 验证覆盖渲染与控制台
