import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ParamField from "./ParamField";
import type { ToolParam } from "../types";

describe("ParamField color 控件（@s4）", () => {
  const param: ToolParam = {
    name: "solid_color", type: "color", required: false,
    description: "纯色背景 HEX", options: [], default: null,
  };

  it("渲染 color input 与 HEX 文本框且双向同步", () => {
    const onChange = vi.fn();
    render(<ParamField param={param} value="#AABBCC" onChange={onChange} />);
    const color = screen.getByLabelText(/纯色背景 HEX/) as HTMLInputElement;
    const hex = screen.getByLabelText("HEX 值") as HTMLInputElement;
    expect(color.type).toBe("color");
    expect(color.value).toBe("#aabbcc");
    expect(hex.value).toBe("#AABBCC");

    fireEvent.change(hex, { target: { value: "#FF0000" } });
    expect(onChange).toHaveBeenCalledWith("#FF0000");
    fireEvent.change(color, { target: { value: "#00ff00" } });
    expect(onChange).toHaveBeenCalledWith("#00FF00");
  });

  it("空值回退默认白色，不触发 NaN", () => {
    render(<ParamField param={param} value={null} onChange={() => {}} />);
    const color = screen.getByLabelText(/纯色背景 HEX/) as HTMLInputElement;
    expect(color.value).toBe("#ffffff");
  });
});
