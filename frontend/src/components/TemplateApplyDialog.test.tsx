import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TemplateApplyDialog from "./TemplateApplyDialog";

describe("TemplateApplyDialog", () => {
  it("@page 套用模板前让用户选择新增页或覆盖所有页面", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<TemplateApplyDialog templateName="圣诞海报" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByText("使用模板")).toBeTruthy();
    expect(screen.getByText(/替换当前所有画布.*圣诞海报/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("tpl-apply-add"));
    expect(onConfirm).toHaveBeenCalledWith("add_page");
    fireEvent.click(screen.getByTestId("tpl-apply-replace"));
    expect(onConfirm).toHaveBeenCalledWith("replace_all");
    fireEvent.click(screen.getByTestId("tpl-apply-cancel"));
    expect(onCancel).toHaveBeenCalled();
  });
});
