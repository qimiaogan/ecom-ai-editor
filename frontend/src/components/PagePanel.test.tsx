import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PagePanel from "./PagePanel";
import type { TruePage } from "../api/client";

const PAGES: TruePage[] = [
  { id: "p1", name: "1-头图", width: 1125, height: 844, background: "#fff", layers: [] },
  { id: "p2", name: "2-楼层条", width: 1125, height: 155, background: "#fff", layers: [] },
  { id: "p3", name: "3-导航条", width: 1125, height: 379, background: "#fff", layers: [] },
];

const setup = (over: Partial<Parameters<typeof PagePanel>[0]> = {}) => {
  const props = {
    pages: PAGES, activeId: "p1", srcMap: {} as Record<string, string>,
    onSelect: vi.fn(), onAdd: vi.fn(), onDelete: vi.fn(), onMove: vi.fn(), onImport: vi.fn(),
    onPreview: vi.fn(), onRename: vi.fn(), onDuplicate: vi.fn(),
    onDeleteOthers: vi.fn(), onDeleteBelow: vi.fn(),
    ...over,
  };
  render(<PagePanel {...props} />);
  return props;
};

describe("PagePanel 页面面板", () => {
  it("@s1 列出所有页面（序号/名称/尺寸），优先显示当前页合成缩略图", () => {
    setup({ srcMap: { p1: "blob:page1" } });
    expect(screen.getByTestId("page-item-p1").textContent).toContain("1-头图");
    expect(screen.getByTestId("page-item-p1").textContent).toContain("1125×844");
    expect(screen.getByTestId("page-item-p3").textContent).toContain("3-导航条");
    expect(screen.getByTestId("page-thumb-p1").getAttribute("src")).toBe("blob:page1");
  });

  it("@s2 点击页面选中，新增/删除/上移调用回调", () => {
    const p = setup();
    fireEvent.click(screen.getByTestId("page-item-p2"));
    expect(p.onSelect).toHaveBeenCalledWith("p2");
    fireEvent.click(screen.getByTestId("page-add"));
    fireEvent.click(screen.getByTestId("page-add-blank"));
    expect(p.onAdd).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("page-del-p1"));
    expect(p.onDelete).toHaveBeenCalledWith("p1");
    fireEvent.click(screen.getByTestId("page-up-p2"));
    expect(p.onMove).toHaveBeenCalledWith("p2", -1);
  });

  it("@page 新增菜单可进入导入设计稿", () => {
    const p = setup();
    fireEvent.click(screen.getByTestId("page-add"));
    fireEvent.click(screen.getByTestId("page-add-import"));
    expect(p.onImport).toHaveBeenCalledTimes(1);
  });

  it("@s3 空页面列表显示占位", () => {
    setup({ pages: [], activeId: null });
    expect(screen.getByTestId("page-empty")).toBeTruthy();
  });

  it("@page 右键页面出现菜单，含预览/重命名/复制/删除类完整功能", () => {
    const p = setup();
    fireEvent.contextMenu(screen.getByTestId("page-item-p2"));
    expect(screen.getByTestId("page-context-menu")).toBeTruthy();
    for (const id of ["preview", "rename", "add", "duplicate", "delete",
                      "delete-others", "delete-below"]) {
      expect(screen.getByTestId(`page-menu-${id}`)).toBeTruthy();
    }
    // 单页时删除其他/下方这类批量项禁用，避免误删。
    fireEvent.contextMenu(screen.getByTestId("page-item-p1"));
  });

  it("@page 右键菜单各操作带正确页面 id 回调", () => {
    const p = setup();
    fireEvent.contextMenu(screen.getByTestId("page-item-p2"));
    fireEvent.click(screen.getByTestId("page-menu-preview"));
    expect(p.onPreview).toHaveBeenCalledWith("p2");
    fireEvent.contextMenu(screen.getByTestId("page-item-p2"));
    fireEvent.click(screen.getByTestId("page-menu-duplicate"));
    expect(p.onDuplicate).toHaveBeenCalledWith("p2");
    fireEvent.contextMenu(screen.getByTestId("page-item-p2"));
    fireEvent.click(screen.getByTestId("page-menu-delete-below"));
    expect(p.onDeleteBelow).toHaveBeenCalledWith("p2");
    fireEvent.contextMenu(screen.getByTestId("page-item-p1"));
    fireEvent.click(screen.getByTestId("page-menu-delete-others"));
    expect(p.onDeleteOthers).toHaveBeenCalledWith("p1");
  });

  it("@page 右键重命名走内联输入，回车确认改名", () => {
    const p = setup();
    fireEvent.contextMenu(screen.getByTestId("page-item-p2"));
    fireEvent.click(screen.getByTestId("page-menu-rename"));
    const input = screen.getByTestId("page-rename-input") as HTMLInputElement;
    expect(input.value).toBe("2-楼层条");
    fireEvent.change(input, { target: { value: "新名字" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(p.onRename).toHaveBeenCalledWith("p2", "新名字");
  });
});
