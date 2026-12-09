import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BeforeAfterSlider from "./BeforeAfterSlider";
import type { LayerView } from "./LayerPanel";

describe("BeforeAfterSlider 图层联动", () => {
  it("@s6 图层可见性/透明度作用于画布结果层", () => {
    const layers: LayerView[] = [
      { id: "base", visible: true, locked: false, opacity: 100 },
      { id: "r1", visible: false, locked: false, opacity: 100 },
      { id: "r2", visible: true, locked: false, opacity: 40 },
    ];
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl="/after.png"
                              activeId="r2" layers={layers} />);
    const after = screen.getByTestId("canvas-after") as HTMLImageElement;
    expect(after.style.opacity).toBe("0.4");
  });

  it("@s1 叠加顺序从底到顶为旧→新（最新结果在最上）", () => {
    const layers: LayerView[] = [
      { id: "base", visible: true, locked: false, opacity: 100 },
      { id: "r1", visible: true, locked: false, opacity: 100 }, // 最新
      { id: "r2", visible: true, locked: false, opacity: 100 }, // 较早
    ];
    const { container } = render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl="/r1.png"
      activeId="r1" layers={layers} layerUrls={{ r1: "blob:r1", r2: "blob:r2" }} />);
    expect(container.querySelector('[data-testid="konva-stage-host"]')?.getAttribute("data-stack-order"))
      .toBe("r2,r1");
  });

  it("@b2 隐藏当前结果层时不显示修后图", () => {
    const layers: LayerView[] = [{ id: "r1", visible: false, locked: false, opacity: 100 }];
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl="/after.png"
                              activeId="r1" layers={layers} />);
    expect(screen.queryByTestId("canvas-after")).toBeNull();
  });
});

describe("BeforeAfterSlider 点选补主体（P0-3）", () => {
  it("@s1 点选模式下点击画布按比例换算前景点并显示标记", () => {
    const onPointsChange = vi.fn();
    const { container } = render(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl={null}
                         pointMode={true} points={[]} onPointsChange={onPointsChange} />
    );
    const img = container.querySelector('[data-testid="canvas-before"]') as HTMLImageElement;
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.click(img, { clientX: 100, clientY: 50 });
    expect(onPointsChange).toHaveBeenCalledTimes(1);
    expect(onPointsChange.mock.calls[0][0][0][2]).toBe(1);
  });

  it("@s3 右键点击记录背景点", () => {
    const onPointsChange = vi.fn();
    const { container } = render(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl={null}
                         pointMode={true} points={[]} onPointsChange={onPointsChange} />
    );
    const img = container.querySelector('[data-testid="canvas-before"]') as HTMLImageElement;
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.contextMenu(img, { clientX: 50, clientY: 25 });
    expect(onPointsChange).toHaveBeenCalledTimes(1);
    expect(onPointsChange.mock.calls[0][0][0][2]).toBe(0);
  });

  it("已有点渲染标记", () => {
    const { container } = render(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl={null}
                         pointMode={true} points={[[100, 100, 1], [50, 50, 0]]} />
    );
    expect(container.querySelectorAll(".canvas-point").length).toBe(2);
  });
});

describe("BeforeAfterSlider 主体变换（P0-2）", () => {
  const transform = { x: 0, y: 0, scale: 1, rotation: 0 };

  it("@t1 结果层应用 transform 样式并在数值变化时更新", () => {
    const { rerender } = render(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png" transform={transform} />
    );
    const wrap = document.querySelector(".canvas-transform") as HTMLElement;
    expect(wrap.style.transform).toContain("translate(0px, 0px)");
    expect(wrap.style.transform).toContain("scale(1)");
    rerender(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png"
                         transform={{ x: 30, y: -20, scale: 1.2, rotation: 15 }} />
    );
    expect(wrap.style.transform).toContain("translate(30px, -20px)");
    expect(wrap.style.transform).toContain("scale(1.2)");
    expect(wrap.style.transform).toContain("rotate(15deg)");
  });

  it("@t2 变换手柄按钮触发 onChange（位移/缩放/旋转/重置）", () => {
    const onChange = vi.fn();
    render(
      <BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png"
                         transform={transform} onTransformChange={onChange} />
    );
    fireEvent.click(screen.getByLabelText("向右移动"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ x: 10 }));
    fireEvent.click(screen.getByLabelText("向上移动"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ y: -10 }));
    fireEvent.click(screen.getByLabelText("放大"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ scale: 1.1 }));
    fireEvent.click(screen.getByLabelText("顺时针旋转"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ rotation: 5 }));
    fireEvent.click(screen.getByLabelText("重置变换"));
    expect(onChange).toHaveBeenCalledWith({ x: 0, y: 0, scale: 1, rotation: 0 });
  });
});

describe("BeforeAfterSlider Konva 文档画布 + 浮动缩放条（任务 29/35）", () => {
  it("@k1 渲染 Konva Stage 容器与浮动缩放条", () => {
    render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png" />);
    expect(screen.getByTestId("konva-stage-host")).toBeTruthy();
    expect(screen.getByTestId("zoom-value").textContent).toBe("100%");
  });

  it("@k2 缩放按钮改变百分比并回显", () => {
    render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png" />);
    fireEvent.click(screen.getByLabelText("放大画布"));
    expect(screen.getByTestId("zoom-value").textContent).toBe("125%");
  });

  it("@k4 点选走 Konva Stage 路径（真机可达），缩放后按原图坐标换算", () => {
    const onPointsChange = vi.fn();
    render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl={null}
                              pointMode={true} points={[]} onPointsChange={onPointsChange} />);
    fireEvent.click(screen.getByLabelText("放大画布"));
    const stage = document.querySelector("[data-konva-stage]") as HTMLElement;
    fireEvent.mouseDown(stage, { clientX: 250, clientY: 125 });
    expect(onPointsChange).toHaveBeenCalledTimes(1);
    expect(onPointsChange.mock.calls[0][0][0].slice(0, 2)).toEqual([200, 100]);
    expect(onPointsChange.mock.calls[0][0][0][2]).toBe(1);
  });

  it("@k5 Konva Stage 右键记录背景点（label=0）", () => {
    const onPointsChange = vi.fn();
    render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl={null}
                              pointMode={true} points={[]} onPointsChange={onPointsChange} />);
    const stage = document.querySelector("[data-konva-stage]") as HTMLElement;
    fireEvent.contextMenu(stage, { clientX: 100, clientY: 50 });
    expect(onPointsChange).toHaveBeenCalledTimes(1);
    expect(onPointsChange.mock.calls[0][0][0]).toEqual([100, 50, 0]);
  });

  it("@k3 适应按钮回到 100%", () => {
    render(<BeforeAfterSlider beforeUrl="/b.png" afterUrl="/a.png" />);
    fireEvent.click(screen.getByLabelText("放大画布"));
    fireEvent.click(screen.getByLabelText("适应画布"));
    expect(screen.getByTestId("zoom-value").textContent).toBe("100%");
  });
});

describe("BeforeAfterSlider 单图展示（用户截图回归）", () => {
  it("@b3 已上传原图但还未出结果时展示原图大图，不再显示空状态", () => {
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl={null} />);
    expect(screen.queryByText("先上传一张商品图，再选工具")).toBeNull();
    const before = screen.getByTestId("canvas-before") as HTMLImageElement;
    expect(before.getAttribute("src")).toBe("/before.png");
    expect(screen.queryByTestId("canvas-after")).toBeNull();
  });

  it("@b4 文生图只有结果没有原图时展示结果大图", () => {
    render(<BeforeAfterSlider beforeUrl={null} afterUrl="/after.png" />);
    expect(screen.queryByText("先上传一张商品图，再选工具")).toBeNull();
    const after = screen.getByTestId("canvas-after") as HTMLImageElement;
    expect(after.getAttribute("src")).toBe("/after.png");
  });

  it("@b5 两者都无时显示可直接编辑的透明空白画布，不再提示上传", () => {
    render(<BeforeAfterSlider beforeUrl={null} afterUrl={null} />);
    expect(screen.getByTestId("canvas-blank")).toBeTruthy();
    expect(screen.queryByText("先上传一张商品图，再选工具")).toBeNull();
    expect(screen.queryByText("上传商品图")).toBeNull();
  });

  it("@b6 两者都有时保留对比滑杆", () => {
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl="/after.png" />);
    expect(screen.getByLabelText("修前修后对比")).toBeTruthy();
  });
});
