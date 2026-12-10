import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ExportDialog from "./ExportDialog";

const PAGES = [
  { id: "p1", name: "头图" },
  { id: "p2", name: "楼层条" },
];

describe("ExportDialog 多页导出", () => {
  it("@s1 默认全选页面、PNG/原图/100%", () => {
    render(<ExportDialog pages={PAGES} onClose={vi.fn()} onDownload={vi.fn()} />);
    expect((screen.getByTestId("export-format") as HTMLSelectElement).value).toBe("PNG");
    expect((screen.getByTestId("export-scale") as HTMLSelectElement).value).toBe("1");
    expect((screen.getByTestId("export-quality") as HTMLSelectElement).value).toBe("100");
    expect(screen.getByTestId("export-selected").textContent).toContain("2");
  });

  it("@s2 可取消选择某页，计数更新", () => {
    render(<ExportDialog pages={PAGES} onClose={vi.fn()} onDownload={vi.fn()} />);
    fireEvent.click(screen.getByTestId("export-page-p2"));
    expect(screen.getByTestId("export-selected").textContent).toContain("1");
  });

  it("@s3 下载按钮把格式/倍数/压缩/选中页传给回调", () => {
    const onDownload = vi.fn();
    render(<ExportDialog pages={PAGES} onClose={vi.fn()} onDownload={onDownload} />);
    fireEvent.change(screen.getByTestId("export-format"), { target: { value: "JPEG" } });
    fireEvent.change(screen.getByTestId("export-scale"), { target: { value: "2" } });
    fireEvent.change(screen.getByTestId("export-quality"), { target: { value: "80" } });
    fireEvent.click(screen.getByTestId("export-download"));
    expect(onDownload).toHaveBeenCalledTimes(1);
    const arg = onDownload.mock.calls[0][0];
    expect(arg.format).toBe("JPEG");
    expect(arg.scale).toBe(2);
    expect(arg.quality).toBe(80);
    expect(arg.pageIds).toEqual(["p1", "p2"]);
  });

  it("@s4 关闭按钮调用 onClose", () => {
    const onClose = vi.fn();
    render(<ExportDialog pages={PAGES} onClose={onClose} onDownload={vi.fn()} />);
    fireEvent.click(screen.getByTestId("export-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

export interface ExportOptions {
  format: "PNG" | "JPEG";
  scale: number;
  quality: number;
  pageIds: string[];
}
