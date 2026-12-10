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
  runTool: vi.fn(async () => ({ result_id: "ai-r1" })),
  addLayer: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [...page.layers, { ...page.layers[0], id: "asset-1", name: "素材", src: "bg-1", z: 1 }] }] })),
  applyTemplate: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [
    { ...page.layers[0], id: "l1", type: "image", name: "背景" },
    { ...page.layers[0], id: "l2", type: "text", name: "标题", content: "SALE" },
    { ...page.layers[0], id: "l3", type: "text", name: "副标题" },
  ] }] })),
  listTemplates: vi.fn(async () => ({ items: [{
    id: "t1", name: "促销主图", owner: "__system__",
    pages: [{ ...page, layers: [
      { ...page.layers[0], id: "tl-bg", name: "背景", src: "bg-1", z: 0 },
      { ...page.layers[0], id: "tl-title", type: "text", name: "主标题", content: "SALE",
        x: 60, y: 80, width: 300, height: 60, z: 1 },
    ] }],
  }] })),
  createTemplate: vi.fn(async () => ({ id: "t-new", name: "我的模板", owner: "demo", pages: [page] })),
  listBgAssets: vi.fn(async () => [{ asset_id: "bg-1", url: "u", width: 1, height: 1, filename: "素材1" }]),
  uploadBgAsset: vi.fn(async () => ({ asset_id: "bg-1", url: "u", width: 1, height: 1 })),
  fetchAssetUrl: vi.fn(async () => "blob:asset"),
  fetchResultUrl: vi.fn(async () => "blob:res"),
  fetchExportBlob: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
  compositePage: vi.fn(async () => ({ result_id: "rid", url: "/api/results/rid" })),
  updateLayerDocument: vi.fn(async (imageId, pages) => ({ ...doc, image_id: imageId, pages, revision: doc.revision + 1 })),
  matting: vi.fn(async () => ({ ...doc, pages: [{ ...page, layers: [
    { ...page.layers[0], id: "base", visible: false },
    { ...page.layers[0], id: "bg-mat", name: "背景 · 原图", src: "img-1", z: 1 },
    { ...page.layers[0], id: "subject", name: "主体 · 智能抠图", src: "res:mat", z: 2 },
  ] }] })),
}));

const renderPage = () => render(<MemoryRouter><TrueLayersPage /></MemoryRouter>);
const renderPageAt = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><TrueLayersPage /></MemoryRouter>);

it("@sc5 从模板中心选模板进入编辑：自动建空白稿并套用该模板", async () => {
  renderPageAt("/design?template=t1");
  await waitFor(() => expect(api.uploadImage).toHaveBeenCalled());
  await waitFor(() => expect(api.applyTemplate).toHaveBeenCalledWith("t1", "img-1", "p1", 1));
  await waitFor(() => expect(screen.getByTestId("tl-page-info")).toBeTruthy());
});

it("@b3 未知模板 id 提示不可用，不抛未捕获异常", async () => {
  renderPageAt("/design?template=missing");
  await waitFor(() => expect(screen.getByTestId("tl-notice").textContent).toContain("模板不可用"));
});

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
    fireEvent.click(screen.getByTestId("tl-compare-toggle"));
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

  it("@s3 AI 助手在最左工具栏（新契约）+ 右栏 tab 保留", async () => {
    renderPage();
    const leftAi = screen.getByTestId("tl-left-ai");
    expect(leftAi).toBeTruthy();
    fireEvent.click(leftAi);
    expect(screen.getByTestId("tl-left-ai-panel")).toBeTruthy();
    expect(screen.getByTestId("tl-left-ai-prompt")).toBeTruthy();
    expect(screen.getByTestId("tl-left-ai-run")).toBeTruthy();
    const tab = screen.getByTestId("tl-right-tab-ai");
    expect(tab).toBeTruthy();
    fireEvent.click(tab);
    expect(screen.getByTestId("tl-ai-prompt")).toBeTruthy();
  });

  it("@s3 右栏 AI 执行接真实 runTool，产出作为新图层加入", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-right-tab-ai"));
    fireEvent.change(screen.getByTestId("tl-ai-prompt"), { target: { value: "换成白色背景" } });
    fireEvent.click(screen.getByTestId("tl-ai-run"));
    await waitFor(() => expect(api.runTool).toHaveBeenCalledWith("background_replace", expect.any(String), { prompt: "换成白色背景" }));
    await waitFor(() => expect(api.updateLayerDocument).toHaveBeenCalled());
  });

  it("@ui 对比可开关：默认关闭，开启后滑块与分割线才出现", async () => {
    renderPage();
    await upload();
    expect(screen.queryByTestId("tl-compare")).toBeNull();
    const toggle = screen.getByTestId("tl-compare-toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("tl-compare")).toBeTruthy();
    fireEvent.click(toggle);
    expect(screen.queryByTestId("tl-compare")).toBeNull();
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

  it("@n1 左栏为 6 项导航，工具带 AI 徽标，抠图 legacy 入口保留", async () => {
    renderPage();
    for (const k of ["templates", "text", "assets", "tools", "team", "mine"]) {
      const btn = screen.getByTestId(`tl-left-${k}`);
      expect(btn.querySelector(".tl-left-icon")).toBeTruthy();
      expect(btn.textContent?.trim().length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId("tl-left-tools").textContent).toContain("AI");
    const legacy = screen.getByTestId("tl-left-matting");
    expect(legacy.querySelector(".tl-left-icon")).toBeTruthy();
    expect(legacy.textContent).toContain("抠图");
    fireEvent.click(legacy);
    expect(screen.getByTestId("tl-matting-panel")).toBeTruthy();
  });

  it("@n2 模板图层行只在右侧面板，且整页套用行为保留", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-0")).toBeTruthy());
    expect(screen.getByTestId("tl-tpl-layer-t1-1").textContent).toContain("文字");
    expect(screen.getByTestId("tl-tpl-layer-t1-0").getAttribute("draggable")).toBe("true");
    // 图层行归右侧「图层」面板，左侧模板卡片内不再展开。
    expect(screen.getByTestId("tl-tpl-layer-t1-0").closest('[data-testid="tl-right"]')).toBeTruthy();
    expect(document.querySelector(".tl-tpl-card .tl-tpl-layers")).toBeNull();
    expect(api.applyTemplate).toHaveBeenCalled();
  });

  it("@n3 点击模板图层行追加独立图层而非替换整页", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-1")).toBeTruthy());
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.click(screen.getByTestId("tl-tpl-layer-t1-1"));
    await waitFor(() => expect(api.addLayer).toHaveBeenCalled());
    const passed = (api.addLayer as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[2];
    expect(passed).toMatchObject({ type: "text", name: "主标题", content: "SALE" });
  });

  it("@n3 模板图层拖到画布按 zoom 与真实 rect 换算落点", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-1")).toBeTruthy());
    let payload = "";
    const dt = {
      types: ["application/x-rb-template-layer"], dropEffect: "none", effectAllowed: "none",
      setData: (mime: string, v: string) => { if (mime === "application/x-rb-template-layer") payload = v; },
      getData: (mime: string) => mime === "application/x-rb-template-layer" ? payload : "",
    };
    fireEvent.dragStart(screen.getByTestId("tl-tpl-layer-t1-1"), { dataTransfer: dt });
    expect(payload).toContain("template-layer");
    const host = screen.getByTestId("true-canvas");
    host.getBoundingClientRect = () => ({
      left: 100, top: 50, width: 756, height: 756, right: 856, bottom: 806, x: 100, y: 50,
      toJSON: () => ({}),
    }) as DOMRect;
    fireEvent.dragOver(host, { dataTransfer: dt });
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 450, clientY: 260 });
    Object.defineProperty(drop, "dataTransfer", { value: dt });
    host.dispatchEvent(drop);
    await waitFor(() => expect(api.addLayer).toHaveBeenCalled());
    const passed = (api.addLayer as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[2];
    // zoom=0.7：视口 (350,210) → 页面 (500,300)；文字层 300×60 居中 → (350,270)。
    expect(passed).toMatchObject({ type: "text", name: "主标题", x: 350, y: 270 });
  });

  it("@b2 非本功能 MIME 的 drop 被忽略，不写图层", async () => {
    renderPage();
    await upload();
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    const dt = { types: ["text/plain"], dropEffect: "none", getData: () => "{}" };
    fireEvent.drop(screen.getByTestId("true-canvas"), { dataTransfer: dt });
    expect(api.addLayer).not.toHaveBeenCalled();
  });

  it("@n4 我的显示当前稿并可保存为模板，团队为诚实占位", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-mine"));
    expect(screen.getByTestId("tl-my-doc").textContent).toContain("img-1");
    (api.listTemplates as ReturnType<typeof vi.fn>).mockClear();
    (api.createTemplate as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.click(screen.getByTestId("tl-save-template"));
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalled());
    const saved = (api.createTemplate as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[1];
    expect(Array.isArray(saved)).toBe(true);
    expect(saved[0].layers.length).toBeGreaterThan(0);
    await waitFor(() => expect(api.listTemplates).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId("tl-left-team"));
    expect(screen.getByTestId("tl-team-panel").textContent).toContain("暂未开放");
  });

  it("@b1 未上传图片时拖入模板图层不写图层", async () => {
    renderPage();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-0")).toBeTruthy());
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    const dt = { types: ["application/x-rb-template-layer"], dropEffect: "none",
      getData: () => JSON.stringify({ kind: "template-layer", templateId: "t1", layerIndex: 0 }) };
    fireEvent.drop(screen.getByTestId("tl-canvas-area"), { dataTransfer: dt });
    expect(api.addLayer).not.toHaveBeenCalled();
  });

  it("@b3 模板层索引越界时 drop 被忽略", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-0")).toBeTruthy());
    const host = screen.getByTestId("true-canvas");
    host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 756, height: 756,
      right: 756, bottom: 756, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    const dt = { types: ["application/x-rb-template-layer"], dropEffect: "none",
      getData: () => JSON.stringify({ kind: "template-layer", templateId: "t1", layerIndex: 99 }) };
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 100, clientY: 100 });
    Object.defineProperty(drop, "dataTransfer", { value: dt });
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    host.dispatchEvent(drop);
    expect(api.addLayer).not.toHaveBeenCalled();
  });

  it("@b4 模板层缩略图加载失败静默，图层行仍渲染", async () => {
    (api.fetchAssetUrl as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("404"));
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-0")).toBeTruthy());
    expect(screen.getByTestId("tl-tpl-layer-t1-0").textContent).toContain("背景");
  });

  it("@b5 drop 落点钳制在页面范围内", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-t1"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-t1-1")).toBeTruthy());
    const host = screen.getByTestId("true-canvas");
    host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 756, height: 756,
      right: 756, bottom: 756, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    const dt = { types: ["application/x-rb-template-layer"], dropEffect: "none",
      getData: () => JSON.stringify({ kind: "template-layer", templateId: "t1", layerIndex: 1 }) };
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 5000, clientY: 5000 });
    Object.defineProperty(drop, "dataTransfer", { value: dt });
    (api.addLayer as ReturnType<typeof vi.fn>).mockClear();
    host.dispatchEvent(drop);
    await waitFor(() => expect(api.addLayer).toHaveBeenCalled());
    const passed = (api.addLayer as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[2];
    expect(passed).toMatchObject({ x: 780, y: 1020 });
  });

  it("@n2 分层模板的静态图片层直接用同源 URL，不请求素材接口", async () => {
    (api.listTemplates as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({
      items: [{ id: "static-tpl", name: "灭菌促销主图", owner: "__system__", pages: [{ ...page, layers: [
        { ...page.layers[0], id: "bg-photo", name: "背景图", src: "/templates-real/winter-skincare.png", z: 0 },
        { ...page.layers[0], id: "badge", name: "蓝色徽章", src: "/template-layers/blue-badge.png", z: 1 },
        { ...page.layers[0], id: "title", type: "text", name: "主标题", content: "灭菌率高达 99.9%", z: 2 },
      ] }] }],
    }));
    (api.fetchAssetUrl as ReturnType<typeof vi.fn>).mockClear();
    renderPage();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-static-tpl")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tl-tpl-static-tpl"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-layer-static-tpl-0")).toBeTruthy());
    expect(api.fetchAssetUrl).not.toHaveBeenCalled();
    expect(screen.getByTestId("tl-tpl-layer-static-tpl-0").querySelector("img")?.getAttribute("src"))
      .toBe("/templates-real/winter-skincare.png");
    expect(screen.getByTestId("tl-tpl-layer-static-tpl-2").textContent).toContain("灭菌率高达 99.9%");
  });

  it("@ui 模板面板是搜索 + 分区 + 封面卡片式，不再是扁平文字列表", async () => {
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-templates"));
    await waitFor(() => expect(screen.getByTestId("tl-tpl-search")).toBeTruthy());
    // 搜索框按名称过滤模板
    fireEvent.change(screen.getByTestId("tl-tpl-search"), { target: { value: "不存在" } });
    expect(screen.queryByTestId("tl-tpl-t1")).toBeNull();
    fireEvent.change(screen.getByTestId("tl-tpl-search"), { target: { value: "" } });
    await waitFor(() => expect(screen.getByTestId("tl-tpl-t1")).toBeTruthy());
    // 分区标题与封面卡片（"最近使用"已移除，mock 1 个模板落在「为你推荐」分区）
    expect(screen.queryByTestId("tl-tpl-section-recent")).toBeNull();
    expect(screen.getByTestId("tl-tpl-section-recommend").textContent).toContain("为你推荐");
    const card = screen.getByTestId("tl-tpl-t1");
    expect(card.querySelector(".tl-tpl-cover")).toBeTruthy();
    expect(card.textContent).toContain("促销主图");
  });

  it("@batch 多选模板进工作台：生成多页面并默认显示第一页", async () => {
    let pagesArg: unknown[] = [];
    (api.updateLayerDocument as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async (_imageId: string, pages: unknown[]) => {
        pagesArg = pages;
        return { ...doc, pages: pages as typeof doc.pages, revision: doc.revision + 1 };
      });
    renderPageAt("/design?templates=t1,t1");
    await waitFor(() => expect(screen.getByTestId("tl-page-info")).toBeTruthy());
    expect((pagesArg as Array<{ name: string }>).length).toBe(2);
    expect((pagesArg as Array<{ name: string }>)[1].name).toContain("促销主图");
    await waitFor(() => expect(screen.getAllByTestId(/^tl-page-/).length).toBeGreaterThanOrEqual(2));
  });

  it("@text 文字素材库按分组展示，点击素材添加带样式的文字层并选中", async () => {
    (api.addLayer as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async (_imageId: string, _pageId: string, layer: Record<string, unknown>) => ({
        ...doc,
        pages: [{ ...page, layers: [...page.layers, { ...page.layers[0], ...layer,
          id: "text-1", type: "text", name: "标题文案", z: 1 }] }],
      }),
    );
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-text"));
    expect(screen.getByTestId("tl-text-search")).toBeTruthy();
    expect(screen.getByTestId("tl-text-group-基础文字")).toBeTruthy();
    expect(screen.getByTestId("tl-text-group-促销标语")).toBeTruthy();
    fireEvent.click(screen.getByTestId("tl-text-material-hero-sale"));
    await waitFor(() => expect(api.addLayer).toHaveBeenCalled());
    const passed = (api.addLayer as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[2];
    expect(passed).toMatchObject({ type: "text", content: "爆款简洁纸品", font_weight: "bold" });
    await waitFor(() => expect(screen.getByTestId("tl-text-toolbar")).toBeTruthy());
  });

  it("@text 顶部样式栏修改字号后持久化到文字图层", async () => {
    (api.addLayer as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async (_imageId: string, _pageId: string, layer: Record<string, unknown>) => ({
        ...doc,
        pages: [{ ...page, layers: [...page.layers, { ...page.layers[0], ...layer,
          id: "text-1", type: "text", name: "标题文案", z: 1 }] }],
      }),
    );
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-text"));
    fireEvent.click(screen.getByTestId("tl-text-material-hero-sale"));
    await waitFor(() => expect(screen.getByTestId("tl-text-toolbar")).toBeTruthy());
    (api.updateLayerDocument as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.change(screen.getByTestId("tl-text-size"), { target: { value: "72" } });
    await waitFor(() => expect(api.updateLayerDocument).toHaveBeenCalled());
    const pages = (api.updateLayerDocument as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[1];
    expect(pages[0].layers.find((l: { id: string }) => l.id === "text-1").font_size).toBe(72);
  });

  it("@text 连续修改样式串行写回，不产生 revision 冲突", async () => {
    let revision = doc.revision;
    (api.updateLayerDocument as ReturnType<typeof vi.fn>).mockImplementation(
      async (_imageId: string, pages: typeof doc.pages, expected?: number) => {
        if (expected !== revision) throw new Error(`revision 冲突：${expected} != ${revision}`);
        revision += 1;
        return { ...doc, pages, revision };
      },
    );
    (api.addLayer as ReturnType<typeof vi.fn>).mockImplementationOnce(
      async (_imageId: string, _pageId: string, layer: Record<string, unknown>) => ({
        ...doc,
        pages: [{ ...page, layers: [...page.layers, { ...page.layers[0], ...layer,
          id: "text-1", type: "text", name: "标题文案", z: 1 }] }],
      }),
    );
    renderPage();
    await upload();
    fireEvent.click(screen.getByTestId("tl-left-text"));
    fireEvent.click(screen.getByTestId("tl-text-material-hero-sale"));
    await waitFor(() => expect(screen.getByTestId("tl-text-toolbar")).toBeTruthy());
    fireEvent.change(screen.getByTestId("tl-text-size"), { target: { value: "72" } });
    fireEvent.change(screen.getByTestId("tl-text-color"), { target: { value: "#f53f3f" } });
    await waitFor(() => expect(api.updateLayerDocument).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(revision).toBeGreaterThan(doc.revision);
    expect(screen.queryByText(/revision 冲突/)).toBeNull();
  });
});
