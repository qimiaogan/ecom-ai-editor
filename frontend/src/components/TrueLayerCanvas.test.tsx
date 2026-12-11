import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, forwardRef } from "react";
import { describe, expect, it, vi } from "vitest";
import TrueLayerCanvas from "./TrueLayerCanvas";
import type { TrueLayer } from "../api/client";

// 保留 ref 与事件回调的 Konva 替身，确保 attach/transform/drag/select 真被触发。
vi.mock("react-konva", () => {
  const Group = forwardRef(({ children, onClick, onDragEnd, ...props }: Record<string, unknown>, ref) => {
    const node = {
      x: () => Number(props.x) || 0, y: () => Number(props.y) || 0,
      rotation: () => Number(props.rotation) || 0, scaleX: () => 1, scaleY: () => 1,
      getAttr: () => undefined,
      scaleXFn: vi.fn(),
    };
    if (typeof ref === "function") (ref as (n: unknown) => void)(node);
    else if (ref && typeof ref === "object") (ref as { current: unknown }).current = node;
    return <div data-konva="Group" data-x={props.x} data-y={props.y}
                data-frame={String(props.draggable !== undefined)}
                data-flip-h={String(props.scaleX === -1)} data-flip-v={String(props.scaleY === -1)}
                data-draggable={String(props.draggable)}
                onClick={() => (onClick as () => void)?.()}
                onDragEnd={() => (onDragEnd as (e: unknown) => void)?.({ target: node })}>{children as React.ReactNode}</div>;
  });
  Group.displayName = "Group";
  const Transformer = forwardRef(({ onTransformEnd, ...props }: Record<string, unknown>, ref) => {
    const attached: unknown[] = [];
    const node = { nodes: () => attached, getLayer: () => ({ batchDraw: vi.fn() }), setNodes: (n: unknown[]) => attached.push(...n) };
    if (typeof ref === "function") (ref as (n: unknown) => void)(node);
    else if (ref && typeof ref === "object") (ref as { current: unknown }).current = node;
    return <button data-konva="Transformer" onClick={() => (onTransformEnd as () => void)?.()}>变换</button>;
  });
  Transformer.displayName = "Transformer";
  const mk = (tag: string) => ({ children, ...props }: Record<string, unknown>) => {
    const fire = (name: string) => (e: React.MouseEvent) => {
      const fn = props[name] as ((ev: unknown) => void) | undefined;
      fn?.({
        target: { getStage: () => ({ getPointerPosition: () => ({ x: e.clientX, y: e.clientY }) }) },
        evt: e,
      });
    };
    return <div data-konva={tag} data-testid={props["data-testid"] as string}
                onMouseDown={fire("onMouseDown")} onMouseMove={fire("onMouseMove")}
                onMouseUp={fire("onMouseUp")} onMouseLeave={fire("onMouseLeave")}
                onTouchStart={fire("onTouchStart") as never} onTouchMove={fire("onTouchMove") as never}
                onTouchEnd={fire("onTouchEnd") as never}>
      {children as React.ReactNode}
    </div>;
  };
  return { Stage: mk("Stage"), Layer: mk("Layer"),
    Image: mk("Image"), Text: mk("Text"), Rect: mk("Rect"), Circle: mk("Circle"), Group, Transformer };
});

const layer = (id: string, z: number): TrueLayer => ({
  id, type: "image", name: id, src: null, content: null,
  x: z * 10, y: 0, width: 100, height: 80, rotation: 0,
  opacity: 1, visible: true, locked: false, z, blend: "normal",
});

it("@t4 图层镜像字段让画布内容节点双向翻转", () => {
  const flipped = { ...layer("mirror", 1), flip_h: true, flip_v: true };
  render(<TrueLayerCanvas layers={[flipped]} width={200} height={200}
                          selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1} />);
  expect(document.querySelector('[data-konva="Group"][data-flip-h="true"][data-flip-v="true"]')).toBeTruthy();
});

describe("TrueLayerCanvas（@t4 真实交互）", () => {
  it("@t4b 远程图片不加 crossOrigin（JD CDN 无 CORS 头，加了必然加载失败变灰框）", async () => {
    const image = layer("remote", 1);
    image.src = "https://img14.360buyimg.com/imgzone/jfs/t1/x.png";
    const assignments: string[] = [];
    const original = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "crossOrigin");
    Object.defineProperty(HTMLImageElement.prototype, "crossOrigin", {
      configurable: true,
      set(v: string) { assignments.push(v); },
      get() { return assignments[assignments.length - 1] || ""; },
    });
    try {
      render(<TrueLayerCanvas layers={[image]} width={200} height={200}
                              srcMap={{ [image.src!]: image.src! }}
                              selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1} />);
      await new Promise((r) => setTimeout(r, 0));
      expect(assignments).not.toContain("anonymous");
    } finally {
      if (original) Object.defineProperty(HTMLImageElement.prototype, "crossOrigin", original);
    }
  });

  it("@t4c srcMap 未映射时使用 layer.src 本身（远程模板图片不再变灰框）", async () => {
    const image = layer("remote2", 1);
    image.src = "https://img14.360buyimg.com/imgzone/jfs/t1/y.png";
    let usedSrc = "";
    const OriginalImage = window.Image;
    class FakeImage {
      set src(v: string) { usedSrc = v; setTimeout(() => this.onload?.(new Event("load")), 0); }
      get src() { return usedSrc; }
      crossOrigin = "";
      onload: ((e: Event) => void) | null = null;
      onerror: ((e: Event) => void) | null = null;
    }
    (window as unknown as { Image: typeof Image }).Image = FakeImage as unknown as typeof Image;
    try {
      render(<TrueLayerCanvas layers={[image]} width={200} height={200} srcMap={{}}
                              selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1} />);
      await new Promise((r) => setTimeout(r, 10));
      expect(usedSrc).toBe(image.src);
    } finally {
      (window as unknown as { Image: typeof Image }).Image = OriginalImage;
    }
  });

  it("@t4 按 z 顺序渲染 N 个独立节点", () => {
    const { container } = render(
      <TrueLayerCanvas layers={[layer("b", 2), layer("a", 1)]} width={200} height={200}
                       selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1} />,
    );
    const groups = container.querySelectorAll('[data-konva="Group"][data-frame="true"]');
    expect(groups.length).toBe(2);
    expect(groups[0].getAttribute("data-x")).toBe("10");
    expect(groups[1].getAttribute("data-x")).toBe("20");
  });

  it("@t4 点击图层触发 onSelect，拖动触发 onChange", () => {
    const onSelect = vi.fn();
    const onChange = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[layer("a", 1)]} width={200} height={200}
                       selectedId="a" onSelect={onSelect} onChange={onChange} zoom={1} />,
    );
    const g = container.querySelector('[data-konva="Group"][data-frame="true"]') as HTMLElement;
    g.click();
    expect(onSelect).toHaveBeenCalledWith("a");
    g.dispatchEvent(new MouseEvent("dragend", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("a", expect.objectContaining({ x: expect.any(Number) }));
  });

  it("@t4 Transformer 变换按钮触发 onChange 写回", () => {
    const onChange = vi.fn();
    render(
      <TrueLayerCanvas layers={[layer("a", 1)]} width={200} height={200}
                       selectedId="a" onSelect={vi.fn()} onChange={onChange} zoom={1} />,
    );
    screen.getByText("变换").click();
    expect(onChange).toHaveBeenCalledWith("a", expect.objectContaining({
      width: expect.any(Number), height: expect.any(Number), rotation: expect.any(Number),
    }));
  });

  it("@sc4 笔画模式下点击画布回调 onStroke，并渲染笔画圆点", () => {
    const onStroke = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[layer("a", 1)]} width={200} height={200}
                       selectedId={null} onSelect={onSelect} onChange={vi.fn()} zoom={1}
                       mattingMode="fg" strokes={[[10, 20, 8, 1]]} onStroke={onStroke} />,
    );
    const stage = container.querySelector('[data-konva="Stage"]') as HTMLElement;
    stage.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(onStroke).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    const circles = container.querySelectorAll('[data-konva="Circle"]');
    expect(circles.length).toBeGreaterThanOrEqual(1);
  });

  it("@s1 笔画模式连续拖拽按指针轨迹采样（非点状），坐标除以 zoom", () => {
    const onStroke = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[]} width={200} height={200}
                       selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={2}
                       mattingMode="fg" brushRadius={4} onStroke={onStroke} />,
    );
    const stage = container.querySelector('[data-konva="Stage"]') as HTMLElement;
    const evt = (type: string, x: number, y: number) => new MouseEvent(type, {
      bubbles: true, clientX: x, clientY: y,
    });
    stage.dispatchEvent(evt("mousedown", 20, 30));
    stage.dispatchEvent(evt("mousemove", 24, 30));  // 逻辑位移 2px < 半径 4 → 不采样
    stage.dispatchEvent(evt("mousemove", 32, 34));  // 逻辑 (16,17) → 采样
    stage.dispatchEvent(evt("mousemove", 40, 34));  // 逻辑 (20,17) → 采样
    stage.dispatchEvent(evt("mouseup", 40, 34));
    stage.dispatchEvent(evt("mousemove", 60, 60));  // 松开后不再采样
    expect(onStroke.mock.calls.map((c) => c.slice(0, 2))).toEqual([[10, 15], [16, 17], [20, 17]]);
    expect(onStroke.mock.calls.every((c) => c[2] === 4 && c[3] === 1)).toBe(true);
  });

  it("@s1 背景笔刷连续拖拽的 label 为 0", () => {
    const onStroke = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[]} width={200} height={200}
                       selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1}
                       mattingMode="bg" brushRadius={6} onStroke={onStroke} />,
    );
    const stage = container.querySelector('[data-konva="Stage"]') as HTMLElement;
    stage.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: 10, clientY: 10 }));
    stage.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 18, clientY: 10 }));
    expect(onStroke).toHaveBeenCalledWith(18, 10, 6, 0);
  });

  it("@t4 隐藏层不渲染、锁定层不可拖动，点位与对比遮罩存在", () => {
    const { container } = render(
      <TrueLayerCanvas layers={[{ ...layer("hidden", 3), visible: false }, { ...layer("locked", 1), locked: true }]}
                       width={200} height={200} selectedId={null} onSelect={vi.fn()} onChange={vi.fn()} zoom={1}
                       pointMode points={[[5, 6, 1]]} onPointAdd={vi.fn()} comparePos={60} />,
    );
    expect(container.querySelectorAll('[data-konva="Group"][data-frame="true"]').length).toBe(1);
    expect(container.querySelector('[data-konva="Group"][data-frame="true"]')?.getAttribute("data-draggable")).toBe("false");
    expect(container.querySelector('[data-konva="Circle"]')).not.toBeNull();
    expect(screen.getByTestId("true-canvas-compare").style.width).toBe("60%");
  });

  it("@n3 drop 按 zoom 与宿主 rect 把视口坐标换算为页面坐标", () => {
    const onDropLayer = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[]} width={200} height={200} selectedId={null}
                       onSelect={vi.fn()} onChange={vi.fn()} zoom={2} onDropLayer={onDropLayer} />,
    );
    const host = container.querySelector('[data-testid="true-canvas"]') as HTMLElement;
    host.getBoundingClientRect = () => ({
      left: 20, top: 10, width: 400, height: 400, right: 420, bottom: 410, x: 20, y: 10,
      toJSON: () => ({}),
    }) as DOMRect;
    const payload = JSON.stringify({ kind: "template-layer", templateId: "t1", layerIndex: 0 });
    const dt = { types: ["application/x-rb-template-layer"], dropEffect: "none", getData: () => payload };
    fireEvent.dragOver(host, { dataTransfer: dt });
    expect(dt.dropEffect).toBe("copy");
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 220, clientY: 130 });
    Object.defineProperty(drop, "dataTransfer", { value: dt });
    host.dispatchEvent(drop);
    expect(onDropLayer).toHaveBeenCalledWith(
      { kind: "template-layer", templateId: "t1", layerIndex: 0 }, 100, 60,
    );
  });

  it("@b2 未知 MIME / 非法 kind 的 drop 被忽略", () => {
    const onDropLayer = vi.fn();
    const { container } = render(
      <TrueLayerCanvas layers={[]} width={200} height={200} selectedId={null}
                       onSelect={vi.fn()} onChange={vi.fn()} zoom={1} onDropLayer={onDropLayer} />,
    );
    const host = container.querySelector('[data-testid="true-canvas"]') as HTMLElement;
    fireEvent.drop(host, { dataTransfer: { types: ["text/plain"], getData: () => "{}" } });
    fireEvent.drop(host, { dataTransfer: {
      types: ["application/x-rb-template-layer"], getData: () => JSON.stringify({ kind: "evil" }),
    } });
    expect(onDropLayer).not.toHaveBeenCalled();
  });
});
