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
