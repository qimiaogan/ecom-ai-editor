import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MinePanel from "./MinePanel";

const ASSETS = [
  { id: "a1", name: "1-头图.png", category: "图片", source: "upload", ref_asset_id: "img-1", created_at: 100 },
  { id: "a2", name: "黑金模板", category: "模板", source: "template", ref_asset_id: "tpl-1", created_at: 90 },
  { id: "a3", name: "背景素材", category: "素材", source: "asset", ref_asset_id: "asset-1", created_at: 80 },
];
const FAVS = [
  { target_type: "template", target_id: "tpl-9", title: "收藏的模板", thumb: "", created_at: 50 },
];

describe("MinePanel 我的面板层级", () => {
  it("@s1 顶部是我的空间/收藏夹两个 tab，默认我的空间", () => {
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={vi.fn()} />);
    expect(screen.getByTestId("mine-tab-space").textContent).toBe("我的空间");
    expect(screen.getByTestId("mine-tab-favorites").textContent).toBe("收藏夹");
    expect(screen.getByTestId("mine-tab-space").getAttribute("aria-selected")).toBe("true");
  });

  it("@s2 我的空间含全部/模板/素材筛选，每类只显示对应项", () => {
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={vi.fn()} />);
    expect(screen.getByTestId("mine-cat-all").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("mine-file-a1")).toBeTruthy();
    expect(screen.getByTestId("mine-file-a2")).toBeTruthy();
    expect(screen.getByTestId("mine-file-a3")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mine-cat-template"));
    expect(screen.getByTestId("mine-file-a2")).toBeTruthy();
    expect(screen.queryByTestId("mine-file-a1")).toBeNull();
    expect(screen.queryByTestId("mine-file-a3")).toBeNull();
    fireEvent.click(screen.getByTestId("mine-cat-asset"));
    expect(screen.getByTestId("mine-file-a3")).toBeTruthy();
    expect(screen.queryByTestId("mine-file-a1")).toBeNull();
  });

  it("@s3 搜索按名称过滤", () => {
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={vi.fn()} />);
    fireEvent.change(screen.getByTestId("mine-search"), { target: { value: "头图" } });
    expect(screen.getByTestId("mine-file-a1")).toBeTruthy();
    expect(screen.queryByTestId("mine-file-a2")).toBeNull();
  });

  it("@s4 收藏夹 tab 显示收藏项", async () => {
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={vi.fn()} />);
    fireEvent.click(screen.getByTestId("mine-tab-favorites"));
    await waitFor(() => expect(screen.getByTestId("mine-fav-tpl-9")).toBeTruthy());
    expect(screen.getByText("收藏的模板")).toBeTruthy();
  });

  it("@s5 点击文件调用 onOpen，上传按钮调用 onUpload", () => {
    const onOpen = vi.fn();
    const onUpload = vi.fn();
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={onOpen} onUpload={onUpload} />);
    fireEvent.click(screen.getByTestId("mine-file-a1"));
    expect(onOpen).toHaveBeenCalledWith(ASSETS[0]);
    fireEvent.click(screen.getByTestId("mine-upload"));
    expect(onUpload).toHaveBeenCalledTimes(1);
  });

  it("@s6 上传下拉含电脑本地/手机扫码/URL链接三种方式", () => {
    const onUpload = vi.fn(), onUrlUpload = vi.fn();
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={onUpload} onUrlUpload={onUrlUpload} />);
    fireEvent.click(screen.getByTestId("mine-upload-caret"));
    expect(screen.getByTestId("mine-upload-local")).toBeTruthy();
    expect(screen.getByTestId("mine-upload-qr")).toBeTruthy();
    expect(screen.getByTestId("mine-upload-url")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mine-upload-local"));
    expect(onUpload).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("mine-upload-caret"));
    fireEvent.click(screen.getByTestId("mine-upload-url"));
    fireEvent.change(screen.getByTestId("mine-url-input"), { target: { value: "https://x/y.png" } });
    fireEvent.click(screen.getByTestId("mine-url-go"));
    expect(onUrlUpload).toHaveBeenCalledWith("https://x/y.png");
  });

  it("@s7 顶部有关闭按钮、缩略图与文件类型标签", () => {
    const onClose = vi.fn();
    render(<MinePanel assets={ASSETS} favorites={FAVS} onOpen={vi.fn()} onUpload={vi.fn()}
                      onClose={onClose} thumbs={{ "img-1": "/thumb.png" }} />);
    fireEvent.click(screen.getByTestId("mine-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
    const img = screen.getByTestId("mine-file-a1").querySelector("img");
    expect(img?.getAttribute("src")).toBe("/thumb.png");
    expect(screen.getByTestId("mine-type-a1").textContent).toBe("PNG");
  });
});
