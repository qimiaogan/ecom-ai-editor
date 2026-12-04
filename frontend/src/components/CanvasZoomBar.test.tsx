import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CanvasZoomBar from "./CanvasZoomBar";

describe("CanvasZoomBar 浮动缩放条", () => {
  it("@s1 显示当前百分比，放大/缩小/适应回调", () => {
    const onChange = vi.fn();
    const onFit = vi.fn();
    render(<CanvasZoomBar zoom={1} onChange={onChange} onFit={onFit} />);
    expect(screen.getByTestId("zoom-value").textContent).toBe("100%");
    fireEvent.click(screen.getByLabelText("放大画布"));
    expect(onChange).toHaveBeenCalledWith(1.25);
    fireEvent.click(screen.getByLabelText("缩小画布"));
    expect(onChange).toHaveBeenCalledWith(0.8);
    fireEvent.click(screen.getByLabelText("适应画布"));
    expect(onFit).toHaveBeenCalledTimes(1);
  });

  it("@b1 缩放到上下限时按钮禁用", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CanvasZoomBar zoom={8} onChange={onChange} onFit={vi.fn()} />);
    expect((screen.getByLabelText("放大画布") as HTMLButtonElement).disabled).toBe(true);
    rerender(<CanvasZoomBar zoom={0.05} onChange={onChange} onFit={vi.fn()} />);
    expect((screen.getByLabelText("缩小画布") as HTMLButtonElement).disabled).toBe(true);
  });
});
