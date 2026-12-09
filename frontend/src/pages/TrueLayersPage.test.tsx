import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import TrueLayersPage from "./TrueLayersPage";

vi.mock("react-konva", () => {
  const mk = (tag: string) => ({ children }: { children?: React.ReactNode }) => (
    <div data-konva={tag}>{children}</div>
  );
  return { Stage: mk("Stage"), Layer: mk("Layer"), Group: mk("Group"),
    Image: mk("Image"), Text: mk("Text"), Rect: mk("Rect"),
    Circle: mk("Circle"), Transformer: mk("Transformer") };
});

const page = {
  id: "p1", name: "页面 1", width: 1080, height: 1080, background: "#ffffff",
  layers: [
    { id: "base", type: "image", name: "背景", src: null, content: null, x: 0, y: 0, width: 1080, height: 1080, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" },
  ],
};
const doc = { image_id: "img-1", revision: 1, history_seq: 0, pages: [page] };

vi.mock("../api/client", () => ({
  uploadImage: vi.fn(async () => "img-1"),
  fetchLayerDocument: vi.fn(async () => doc),
  addLayer: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [...page.layers, { ...page.layers[0], id: "asset-1", name: "素材", src: "bg-1", z: 1 }] }] })),
  applyTemplate: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [
    { ...page.layers[0], id: "l1", type: "image", name: "背景" },
    { ...page.layers[0], id: "l2", type: "text", name: "标题", content: "SALE" },
    { ...page.layers[0], id: "l3", type: "text", name: "副标题" },
  ] }] })),
  listTemplates: vi.fn(async () => ({ items: [{ id: "t1", name: "促销主图" }] })),
  listBgAssets: vi.fn(async () => [{ asset_id: "bg-1", url: "u", width: 1, height: 1, filename: "素材1" }]),
  uploadBgAsset: vi.fn(async () => ({ asset_id: "bg-1", url: "u", width: 1, height: 1 })),
  fetchAssetUrl: vi.fn(async () => "blob:asset"),
  fetchResultUrl: vi.fn(async () => "blob:res"),
  compositePage: vi.fn(async () => ({ result_id: "rid", url: "/api/results/rid" })),
  updateLayerDocument: vi.fn(async () => doc),
}));

const renderPage = () => render(<MemoryRouter><TrueLayersPage /></MemoryRouter>);

async function upload() {
  const input = screen.getByTestId("tl-upload") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByTestId("tl-page-info")).toBeTruthy());
}

describe("TrueLayersPage @t1..@t6", () => {
  it("@t1 上传后页面显示基础图层（完整字段）", async () => {
    renderPage();
    await upload();
    expect(screen.getByTestId("tl-layer-base")).toBeTruthy();
    expect(screen.getByTestId("tl-layer-base").textContent).toContain("图片");
  });

  it("@t5 素材是单个图层，点击后新增一行", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-assets"));
    await waitFor(() => expect(screen.getByTestId("tl-asset-bg-1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-asset-bg-1"));
    await waitFor(() => expect(screen.getByTestId("tl-layer-asset-1")).toBeTruthy());
  });

  it("@t2 模板一次生成多个独立图层", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-layers").querySelectorAll(".tl-layer").length).toBe(3));
  });

  it("@t6 页面列表、尺寸/背景、透明度与排序控件可用", async () => {
    renderPage();
    await upload();
    expect(screen.getByTestId("tl-page-list")).toBeTruthy();
    expect(screen.getByTestId("tl-add-page")).toBeTruthy();
    expect(screen.getByTestId("tl-page-width")).toBeTruthy();
    expect(screen.getByTestId("tl-page-height")).toBeTruthy();
    expect(screen.getByTestId("tl-page-bg")).toBeTruthy();
    document.querySelector(".tl-layer")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await waitFor(() => expect(screen.getByTestId("tl-prop-opacity")).toBeTruthy());
    expect(document.querySelector('[data-testid^="tl-layer-up-"]')).not.toBeNull();
    expect(document.querySelector('[data-testid^="tl-layer-down-"]')).not.toBeNull();
  });

  it("@t4 对比滑杆与点选模式接线", async () => {
    renderPage();
    await upload();
    expect(screen.getByTestId("tl-compare")).toBeTruthy();
    const toggle = screen.getByTestId("tl-point-mode");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
  });

  it("@t6 历史默认收起，中文标注，左侧四入口", async () => {
    renderPage();
    expect(screen.queryByTestId("tl-history")).toBeNull();
    expect(screen.getByTestId("tl-left-ai").textContent).toContain("AI 助手");
    expect(screen.getByTestId("tl-left-templates").textContent).toContain("模板");
    expect(screen.getByTestId("tl-left-assets").textContent).toContain("素材");
    fireEvent.click(screen.getByTestId("tl-history-toggle"));
    expect(screen.getByTestId("tl-history")).toBeTruthy();
    expect(screen.getByTestId("tl-history").textContent).toContain("撤销");
  });
});
