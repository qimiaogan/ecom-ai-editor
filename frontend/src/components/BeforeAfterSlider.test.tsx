import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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

  it("@b2 隐藏当前结果层时不显示修后图", () => {
    const layers: LayerView[] = [{ id: "r1", visible: false, locked: false, opacity: 100 }];
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl="/after.png"
                              activeId="r1" layers={layers} />);
    expect(screen.queryByTestId("canvas-after")).toBeNull();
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

  it("@b5 两者都无才显示空状态引导", () => {
    render(<BeforeAfterSlider beforeUrl={null} afterUrl={null} />);
    expect(screen.getByText("先上传一张商品图，再选工具")).toBeTruthy();
  });

  it("@b6 两者都有时保留对比滑杆", () => {
    render(<BeforeAfterSlider beforeUrl="/before.png" afterUrl="/after.png" />);
    expect(screen.getByLabelText("修前修后对比")).toBeTruthy();
  });
});
