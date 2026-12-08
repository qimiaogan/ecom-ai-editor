# 规格：免费 BYOK + 修图优先（第一版）

用户决策：项目不收费、不销售积分；用户自带模型 Key；平台以后通过明确标注的静态广告/赞助变现。第一版仍以修图为核心，不删除已有工具与画布。

## Must Have

- 首页首屏突出“开始修图/上传图片”，工具卡直接进入工作台并预选对应工具。
- 模板卡携带 prompt 进入工作台，工作台自动填入 prompt。
- 工作台提供模型 Key 设置：服务商 + Key，保存在 `sessionStorage`，关闭标签页即失效。
- 所有模型调用请求携带 `X-Provider-Name` / `X-Provider-Key`；Key 不进 URL、body、params、history、SSE 消息、日志。
- 后端请求级读取 Key 并注入 Provider；无 Key 时回落环境变量或 mock。
- 工作台不再显示“套餐/剩余/升级 Pro”；首页和工作台各有一个明确标注“赞助”的本地静态广告位，不加载第三方脚本。
- 保留现有 34 个工具、Konva 画布、图层、历史、批量能力。

## Should Have

- 一键清除 Key。
- Header Key 优先级高于工具表单里的 provider 名称；无 Header provider 时用工具表单 provider。
- Key 出现在厂商异常文本中时后端做脱敏。

## Out of Scope

- 实际厂商连通性测试与余额查询。
- 删除后端 billing/quota 表或接口（本版只去掉收费 UI，防止扩大改动面）。
- 接入第三方广告 SDK、个性化推荐、追踪像素。
- 支付、订阅、积分充值。

## 验收场景

- @s1 首页首屏有“开始修图”和“上传图片”主按钮。
- @s2 点击首页工具卡进入 `/editor?tool=<tool>&prompt=<encoded>`，工作台预选该工具并填入 prompt。
- @s3 点击模板卡进入工作台并填入模板 prompt。
- @s4 保存 Key 后请求头出现 `X-Provider-Name` / `X-Provider-Key`；清除后消失。
- @s5 工作台无“套餐/剩余/升级”文案。
- @s6 首页/工作台有 `data-testid="sponsor-banner"` 且标注“赞助”，资源来自本地 `/ads/`。
- @s7 后端带 Header Key 调工具后，响应、历史 meta、SSE 消息均不含 Key 明文。
- @s8 无 Header Key 时行为与现有环境变量/mock 路径一致。
- @s9 全量测试、typecheck/lint/build、真机三断点通过。
