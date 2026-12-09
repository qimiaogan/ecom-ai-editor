import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import TrueLayersPage from "./TrueLayersPage";
import * as api from "../api/client";

vi.mock("react-konva", () => {
  const mk = (tag: string) => ({ children, ...props }: Record<string, unknown>) => {
    const fire = (name: string) => (e: React.MouseEvent) => {
      const fn = props[name] as ((ev: unknown) => void) | undefined;
      fn?.({
        target: { getStage: () => ({ getPointerPosition: () => ({ x: e.clientX, y: e.clientY }) }) },
        evt: e,
      });
    };
    return <div data-konva={tag}
                onMouseDown={fire("onMouseDown")} onMouseMove={fire("onMouseMove")}
                onMouseUp={fire("onMouseUp")} onMouseLeave={fire("onMouseLeave")}>
      {children as React.ReactNode}
    </div>;
  };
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
  updateLayerDocument: vi.fn(async (imageId, pages) => ({ ...doc, image_id: imageId, pages, revision: doc.revision + 1 })),
  matting: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [
    { ...page.layers[0], id: "base", visible: false },
    { ...page.layers[0], id: "bg-mat", name: "背景 · 原图", src: "img-1", z: 1 },
    { ...page.layers[0], id: "subject", name: "主体 · 智能抠图", src: "res:mat", z: 2 },
  ] }] })),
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

  it("@t6 历史默认收起，中文标注，左侧四入口（AI 已移右栏）", async () => {
    renderPage();
    expect(screen.queryByTestId("tl-history")).toBeNull();
    expect(screen.getByTestId("tl-right-tab-ai").textContent).toContain("AI 助手");
    expect(screen.getByTestId("tl-left-templates").textContent).toContain("模板");
    expect(screen.getByTestId("tl-left-assets").textContent).toContain("素材");
    fireEvent.click(screen.getByTestId("tl-history-toggle"));
    expect(screen.getByTestId("tl-history")).toBeTruthy();
    expect(screen.getByTestId("tl-history").textContent).toContain("撤销");
  });

  it("@s3 AI 助手在右侧 tab，左栏不再有 AI 入口", async () => {
    renderPage();
    expect(screen.queryByTestId("tl-left-ai")).toBeNull();
    const tab = screen.getByTestId("tl-right-tab-ai");
    expect(tab).toBeTruthy();
    fireEvent.click(tab);
    expect(screen.getByTestId("tl-ai-prompt")).toBeTruthy();
    expect(screen.getByTestId("tl-ai-run")).toBeTruthy();
  });

  it("@s4 左侧为一排图标按钮，模板/素材/文字/抠图入口保留", async () => {
    renderPage();
    for (const k of ["templates", "assets", "text", "matting"]) {
      const btn = screen.getByTestId(`tl-left-${k}`);
      expect(btn.querySelector(".tl-left-icon")).toBeTruthy();
      expect(btn.textContent?.trim().length).toBeGreaterThan(0);
    }
  });

  it("@sc4 抠图入口可切换前景/背景笔画并执行智能抠图", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-matting"));
    expect(screen.getByTestId("tl-matting-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("tl-brush-fg"));
    expect(screen.getByTestId("tl-brush-fg").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("tl-brush-bg"));
    expect(screen.getByTestId("tl-brush-bg").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("tl-matting-run"));
    await waitFor(() => expect(screen.getByTestId("tl-layer-subject")).toBeTruthy());
    expect(screen.getByTestId("tl-layers").querySelectorAll(".tl-layer").length).toBe(3);
  });

  it("@s1 连续拖拽的笔刷写入 matting 请求且不超过后端 200 笔上限", async () => {
    (api.matting as ReturnType<typeof vi.fn>).mockClear();
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-matting"));
    fireEvent.click(screen.getByTestId("tl-brush-fg"));
    const stage = document.querySelector('[data-konva="Stage"]') as HTMLElement;
    fireEvent.mouseDown(stage, { clientX: 10, clientY: 10 });
    for (let i = 1; i <= 230; i++) {
      fireEvent.mouseMove(stage, { clientX: 10 + i * 10, clientY: 10 + (i % 3) * 10 });
    }
    fireEvent.mouseUp(stage, { clientX: 2310, clientY: 10 });
    fireEvent.click(screen.getByTestId("tl-matting-run"));
    await waitFor(() => expect(api.matting).toHaveBeenCalled());
    const strokes = (api.matting as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[2] as number[][];
    expect(strokes.length).toBeGreaterThan(20);   // 真连续采样，不是单击一个点
    expect(strokes.length).toBeLessThanOrEqual(200); // 后端 MattingIn.strokes max_length=200
  });

  it("@sc5 二次上传保留已有图层，只更新底图 src", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-assets"));
    await waitFor(() => expect(screen.getByTestId("tl-asset-bg-1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-asset-bg-1"));
    await waitFor(() => expect(screen.getByTestId("tl-layer-asset-1")).toBeTruthy());
    const before = screen.getByTestId("tl-layers").querySelectorAll(".tl-layer").length;
    const input = screen.getByTestId("tl-upload") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["y"], "q.png", { type: "image/png" })] } });
    await waitFor(() => expect(api.updateLayerDocument).toHaveBeenCalled());
    const call = (api.updateLayerDocument as ReturnType<typeof vi.fn>).mock.calls.at(-1);
    const pages = call?.[1] as { layers: { id: string; src: string | null; name: string }[] }[];
    expect(pages[0].layers).toHaveLength(before);
    expect(pages[0].layers[0].src).toBe("img-1");
    expect(pages[0].layers[1].name).toBe("素材");
    expect(screen.getByTestId("tl-layers").querySelectorAll(".tl-layer").length).toBe(before);
  });
});
