import { vi } from "vitest";

// jsdom 无 Canvas 2D 上下文：Konva 组件以轻量 DOM 替身验证接线与 props，
// 真实渲染由 scripts/visual_check.mjs 的浏览器验证覆盖。
vi.mock("react-konva", async () => {
  const React = await import("react");
  const stub = (tag: string) => (props: Record<string, unknown>) => {
    const { children, ...rest } = props;
    return React.createElement(tag, rest, children as React.ReactNode);
  };
  const Stage = (props: Record<string, unknown>) => {
    const { children, onMouseDown, onContextMenu, ...rest } = props;
    const toKonvaEvent = (e: React.MouseEvent<HTMLDivElement>, button: number) => ({
      target: { getStage: () => ({ getPointerPosition: () => ({ x: e.clientX, y: e.clientY }) }) },
      evt: { button, preventDefault: () => undefined },
    });
    return React.createElement("div", {
      ...rest,
      "data-konva-stage": "true",
      onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => {
        // jsdom 无真实画布指针：用 clientX/clientY 模拟 Konva getPointerPosition。
        (onMouseDown as ((ev: ReturnType<typeof toKonvaEvent>) => void) | undefined)
          ?.(toKonvaEvent(e, e.button));
      },
      onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => {
        (onContextMenu as ((ev: ReturnType<typeof toKonvaEvent>) => void) | undefined)
          ?.(toKonvaEvent(e, 2));
      },
    }, children as React.ReactNode);
  };
  return {
    Stage,
    Layer: stub("div"),
    Group: stub("div"),
    Image: stub("img"),
    Circle: stub("div"),
  };
});
