import { vi } from "vitest";

// jsdom 无 Canvas 2D 上下文：Konva 组件以轻量 DOM 替身验证接线与 props，
// 真实渲染由 scripts/visual_check.mjs 的浏览器验证覆盖。
vi.mock("react-konva", async () => {
  const React = await import("react");
  const stub = (tag: string) => (props: Record<string, unknown>) => {
    const { children, ...rest } = props;
    return React.createElement(tag, rest, children as React.ReactNode);
  };
  return {
    Stage: stub("div"),
    Layer: stub("div"),
    Group: stub("div"),
    Image: stub("img"),
    Circle: stub("div"),
  };
});
