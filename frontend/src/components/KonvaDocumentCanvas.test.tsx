import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import KonvaDocumentCanvas from "./KonvaDocumentCanvas";

// jsdom 不真正加载图片：让 Image 同步触发 onload，使 useLoadedImage 拿到带尺寸的图。
vi.stubGlobal("Image", class {
  onload: (() => void) | null = null;
  crossOrigin = "";
  set src(_v: string) { this.onload?.(); }
  naturalWidth = 100;
  naturalHeight = 100;
});

vi.mock("react-konva", () => ({
  Stage: ({ children, ...props }: Record<string, unknown>) => (
    <div data-konva="Stage" data-testid="konva-stage-host" {...props as object}>{children as React.ReactNode}</div>
  ),
  Layer: ({ children, ...props }: Record<string, unknown>) => (
    <div data-konva="Layer" data-opacity={props.opacity as number}>{children as React.ReactNode}</div>
  ),
  Group: ({ children }: Record<string, unknown>) => <div data-konva="Group">{children as React.ReactNode}</div>,
  Image: () => <div data-konva="Image" />,
  Circle: () => <div data-konva="Circle" />,
}));

const stack = [
  { id: "bottom", url: "blob:b", opacity: 100, visible: true },
  { id: "hidden", url: "blob:h", opacity: 100, visible: false },
  { id: "top", url: "blob:t", opacity: 50, visible: true },
];

describe("KonvaDocumentCanvas 多层叠加", () => {
  it("@s1 按 z 顺序绘制所有可见结果层，隐藏层不渲染", () => {
    const { container } = render(
      <KonvaDocumentCanvas beforeUrl={null} afterUrl={null} comparePos={0}
                           transform={{ x: 0, y: 0, scale: 1, rotation: 0 }}
                           afterOpacity={1} pointMode={false} points={[]} zoom={1}
                           onPointAdd={vi.fn()} stack={stack} />,
    );
    const layers = container.querySelectorAll('[data-konva="Layer"]');
    expect(layers.length).toBe(2); // hidden 被过滤，只剩 bottom + top
    expect(layers[0].getAttribute("data-opacity")).toBe("1");
    expect(layers[1].getAttribute("data-opacity")).toBe("0.5");
    expect(container.querySelectorAll('[data-konva="Image"]').length).toBe(2);
  });

  it("@fit 大图按容器缩放，避免画布内部滚动条", () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(50);
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(50);
    const { container } = render(
      <KonvaDocumentCanvas beforeUrl={null} afterUrl="blob:large" comparePos={0}
                           transform={{ x: 0, y: 0, scale: 1, rotation: 0 }}
                           afterOpacity={1} pointMode={false} points={[]} zoom={1}
                           onPointAdd={vi.fn()} />,
    );
    const stage = container.querySelector('[data-konva="Stage"]') as HTMLElement;
    expect(Number(stage.getAttribute("width"))).toBe(50);
    expect(Number(stage.getAttribute("height"))).toBe(50);
    width.mockRestore();
    height.mockRestore();
  });

  it("@s3 未传 stack 时保持单图行为（向后兼容）", () => {
    const { container } = render(
      <KonvaDocumentCanvas beforeUrl={null} afterUrl="blob:only" comparePos={0}
                           transform={{ x: 0, y: 0, scale: 1, rotation: 0 }}
                           afterOpacity={1} pointMode={false} points={[]} zoom={1}
                           onPointAdd={vi.fn()} />,
    );
    expect(container.querySelectorAll('[data-konva="Image"]').length).toBe(1);
  });
});
