import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DesignImportDialog from "./DesignImportDialog";

describe("DesignImportDialog", () => {
  it("@page 导入设计稿：未选文件禁用完成，选择后可提交并对 PSD/Sketch 给出说明", () => {
    const onImport = vi.fn();
    const onClose = vi.fn();
    render(<DesignImportDialog onImport={onImport} onClose={onClose} />);
    expect(screen.getByText("导入设计稿")).toBeTruthy();
    expect(screen.getByText(/PSD\/Sketch 请先导出为 PNG/)).toBeTruthy();
    const done = screen.getByTestId("design-import-submit") as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    const file = new File(["x"], "poster.png", { type: "image/png" });
    fireEvent.change(screen.getByTestId("design-import-file"), { target: { files: [file] } });
    expect(done.disabled).toBe(false);
    fireEvent.click(done);
    expect(onImport).toHaveBeenCalledWith([file]);
    fireEvent.click(screen.getByTestId("design-import-close"));
    expect(onClose).toHaveBeenCalled();
  });
});
