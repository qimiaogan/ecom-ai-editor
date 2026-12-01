import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AssetLibrary from "./AssetLibrary";

vi.mock("../api/client", () => ({
  listBgAssets: vi.fn(),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  fetchAssetUrl: vi.fn(),
}));

import * as api from "../api/client";

const listBgAssets = api.listBgAssets as unknown as ReturnType<typeof vi.fn>;
const uploadBgAsset = api.uploadBgAsset as unknown as ReturnType<typeof vi.fn>;
const deleteBgAsset = api.deleteBgAsset as unknown as ReturnType<typeof vi.fn>;
const fetchAssetUrl = api.fetchAssetUrl as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listBgAssets.mockResolvedValue([]);
  fetchAssetUrl.mockResolvedValue("blob:secure");
  uploadBgAsset.mockResolvedValue({ asset_id: "a1" });
  deleteBgAsset.mockResolvedValue({ ok: true });
});

describe("AssetLibrary（设计稿背景素材库）", () => {
  it("素材缩略图用 JWT blob URL，点击后回调选中 id", async () => {
    listBgAssets.mockResolvedValue([
      { asset_id: "a1", url: "/api/assets/background/a1", width: 800, height: 600, filename: "studio.png", content_type: "image/png" },
    ]);
    const onSelect = vi.fn();
    render(<AssetLibrary selectedId={null} onSelect={onSelect} />);

    const img = await waitFor(() => {
      const el = document.querySelector(".al-asset img") as HTMLImageElement | null;
      expect(el?.getAttribute("src")).toBe("blob:secure");
      return el as HTMLImageElement;
    });
    expect(img.getAttribute("src")).not.toContain("/api/assets/background/");
    fireEvent.click(document.querySelector(".al-asset") as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith("a1");
  });

  it("删除当前选中素材时通知父组件清空选择", async () => {
    listBgAssets.mockResolvedValueOnce([
      { asset_id: "a1", url: "/u", width: 800, height: 600, filename: "a.png", content_type: "image/png" },
    ]).mockResolvedValue([]);
    const onSelect = vi.fn();
    render(<AssetLibrary selectedId="a1" onSelect={onSelect} />);

    await screen.findByText(/a\.png/);
    fireEvent.click(document.querySelector(".al-asset-del") as HTMLElement);
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(null));
  });

  it("上传新素材后刷新列表", async () => {
    const onSelect = vi.fn();
    render(<AssetLibrary selectedId={null} onSelect={onSelect} />);
    const file = new File(["x"], "bg.png", { type: "image/png" });
    fireEvent.change(document.querySelector(".al input[type=file]") as HTMLInputElement, {
      target: { files: [file] },
    });
    await waitFor(() => expect(uploadBgAsset).toHaveBeenCalledWith(file));
  });
});
