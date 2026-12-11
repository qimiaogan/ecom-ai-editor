import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BatchReplaceProducts, { type BatchReplaceImage } from "./BatchReplaceProducts";
import type { TrueLayer } from "../api/client";

const product = (id: string, name: string, src: string | null): TrueLayer => ({
  id, type: "image", name, src, content: null, x: 0, y: 0, width: 100, height: 100,
  rotation: 0, opacity: 1, visible: true, locked: false, z: 1, blend: "normal", role: "商品",
});

const assets = [
  { id: "ua1", name: "红色相机.png", category: "", source: "upload", ref_asset_id: "asset-red", created_at: 0 },
  { id: "ua2", name: "绿色杯子.jpg", category: "", source: "upload", ref_asset_id: "asset-green", created_at: 0 },
];

function setup(overrides: Partial<React.ComponentProps<typeof BatchReplaceProducts>> = {}) {
  const props = {
    productLayers: [product("p1", "商品1", "old1"), product("p2", "商品2", "old2")],
    assets,
    favorites: [],
    thumbs: { old1: "blob:old1", old2: "blob:old2", "asset-red": "blob:red", "asset-green": "blob:green" },
    onClose: vi.fn(),
    onUpload: vi.fn(async (): Promise<BatchReplaceImage[]> => []),
    onApply: vi.fn(async () => undefined),
    ...overrides,
  };
  render(<BatchReplaceProducts {...props} />);
  return props;
}

describe("BatchReplaceProducts（批量导入商品）", () => {
  it("第一步列出所有商品图层并默认勾选，取消后不能下一步", () => {
    setup();
    expect(screen.getByText(/请确认修改好模板内容后再批量导入商品/)).toBeTruthy();
    expect(screen.getByTestId("brp-layer-p1").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("brp-layer-p2").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("brp-layer-thumb-p1").getAttribute("src")).toBe("blob:old1");
    fireEvent.click(screen.getByTestId("brp-layer-p1"));
    fireEvent.click(screen.getByTestId("brp-layer-p2"));
    expect((screen.getByTestId("brp-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("第二步按选择顺序映射图片到商品，完成写回顺序一一对应", async () => {
    const props = setup();
    fireEvent.click(screen.getByTestId("brp-next"));
    fireEvent.click(screen.getByTestId("brp-asset-ua2"));
    fireEvent.click(screen.getByTestId("brp-asset-ua1"));
    expect(screen.getByTestId("brp-selected").textContent).toContain("已选中 2/2");
    // 拖拽调整顺序：绿色杯子排到第一位。
    fireEvent.click(screen.getByTestId("brp-up-1"));
    fireEvent.click(screen.getByTestId("brp-finish"));
    await waitFor(() => expect(props.onApply).toHaveBeenCalledWith([
      { layerId: "p1", src: "asset-red" },
      { layerId: "p2", src: "asset-green" },
    ]));
    expect(props.onClose).toHaveBeenCalled();
  });

  it("两张素材共用同一 ref_asset_id 时只选中点击的那张", () => {
    const duplicated = [
      { ...assets[0], id: "dup-a" },
      { ...assets[0], id: "dup-b" },
      { ...assets[1], id: "other" },
    ];
    setup({ assets: duplicated });
    fireEvent.click(screen.getByTestId("brp-next"));
    fireEvent.click(screen.getByTestId("brp-asset-dup-a"));
    expect(screen.getByTestId("brp-asset-dup-a").className).toContain("selected");
    expect(screen.getByTestId("brp-asset-dup-b").className).not.toContain("selected");
    expect(screen.getByTestId("brp-selected").textContent).toContain("已选中 1/2");
  });

  it("上传的新图加入已选列表，数量不足时完成按钮禁用", async () => {
    const onUpload = vi.fn(async () => [{ key: "upload-1", src: "new-asset", name: "新图.png", thumb: "blob:new" }]);
    const props = setup({ onUpload });
    fireEvent.click(screen.getByTestId("brp-next"));
    expect((screen.getByTestId("brp-finish") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("brp-upload-input"), {
      target: { files: [new File(["x"], "new.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(onUpload).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("brp-selected").textContent).toContain("已选中 1/2"));
    expect((screen.getByTestId("brp-finish") as HTMLButtonElement).disabled).toBe(true);
    expect(props.onApply).not.toHaveBeenCalled();
  });
});
