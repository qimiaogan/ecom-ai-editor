# ADR-0001 前端 UI 技术栈：React 19 + react-konva + Ant Design 5

- **决定**：
  - 画布与图层/选区/对比用 **react-konva**（Konva 的 React 绑定）——这是本产品"指哪打哪 + 可精修"能力的核心，不是普通 `<img>` 展示。
  - 面板/按钮/弹窗/表单等 chrome 用 **Ant Design 5** 组件库 + 其 `theme` token；图标只用 `@ant-design/icons`。
  - 布局/间距用 **TailwindCSS** 默认刻度 + antd token，禁止魔法值。
  - 状态用 **Zustand**（项目/图层/选区/agent 坞分 slice）。
- **否掉了什么**：
  - 纯 antd + `<img>` 展示（无图层/选区能力，做不了编辑器）。
  - 自造 Canvas 引擎（重复造轮子，Konva 已是工业级）。
  - 多套 UI 库混用（与已铺开代码互斥）。
- **约束**：基础组件用 antd，不许自造；图标禁止手画 SVG/混用其它图标库；画布专属组件才用 Konva。
- **视觉定位**：专业生产工具——三栏工作台、深色画布区、高密度信息、对话即指令、对比滑杆一等公民（区别于 MuseUI 的"灵感玩具"浅色低密度）。
