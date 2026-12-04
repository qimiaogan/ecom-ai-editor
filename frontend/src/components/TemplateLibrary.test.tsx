import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TemplateLibrary from "./TemplateLibrary";

describe("TemplateLibrary 模板库瀑布流", () => {
  it("@s1 渲染模板卡片缩略图与名称", () => {
    render(<TemplateLibrary onApply={vi.fn()} />);
    expect(screen.getAllByTestId(/^template-/).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("白底主图")).toBeTruthy();
  });

  it("@s2 点击套用模板写入 prompt", () => {
    const onApply = vi.fn();
    render(<TemplateLibrary onApply={onApply} />);
    fireEvent.click(screen.getByTestId("template-white"));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0]).toContain("纯白");
  });

  it("@b1 未传回调点击不抛错", () => {
    render(<TemplateLibrary />);
    fireEvent.click(screen.getByTestId("template-scene"));
  });
});
