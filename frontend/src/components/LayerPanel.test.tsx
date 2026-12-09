import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LayerPanel from "./LayerPanel";
import * as client from "../api/client";
import type { HistoryItem } from "../types";

vi.mock("../api/client", () => ({
  fetchLayerDoc: vi.fn(async () => ({ image_id: "img-1", revision: 0, history_seq: 0, layers: [] })),
  putLayerDoc: vi.fn(async (...args: unknown[]) => ({ image_id: "img-1", revision: 1, history_seq: 0, layers: args[2] })),
  layerUndo: vi.fn(async () => ({ image_id: "img-1", revision: 1, history_seq: 0, layers: [] })),
  layerRedo: vi.fn(async () => ({ image_id: "img-1", revision: 2, history_seq: 0, layers: [] })),
  fetchResultUrl: vi.fn(async (id: string) => `blob:${id}`),
}));

// /api/history 按最新在前返回（store.list_history 反转后给前端）
const history: HistoryItem[] = [
  { result_id: "r2", tool: "adjust", ts: 2 },
  { result_id: "r1", tool: "background_replace", ts: 1 },
];

describe("LayerPanel", () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    vi.mocked(client.fetchLayerDoc).mockImplementation(async () => ({
      image_id: "img-1", revision: 0, history_seq: 0, layers: [],
    }));
    vi.mocked(client.putLayerDoc).mockImplementation(async (_imageId, _revision, layers) => ({
      image_id: "img-1", revision: 1, history_seq: 0, layers,
    }));
    vi.mocked(client.layerUndo).mockImplementation(async () => ({
      image_id: "img-1", revision: 1, history_seq: 0, layers: [],
    }));
    vi.mocked(client.layerRedo).mockImplementation(async () => ({
      image_id: "img-1", revision: 2, history_seq: 0, layers: [],
    }));
  });

  it("@s1 无图片时不显示历史残留图层，只显示空态文案", () => {
    render(<LayerPanel history={history} activeId={null} onPick={vi.fn()} hasImage={false} />);
    expect(screen.queryByTestId("layer-r1")).toBeNull();
    expect(screen.queryByTestId("layer-r2")).toBeNull();
    expect(screen.queryByText("背景图层")).toBeNull();
    expect(screen.getByText("上传图片后显示图层")).toBeTruthy();
  });

  it("@s2 透明度滑块有可见百分比标签与中文控件说明", () => {
    render(<LayerPanel history={history} activeId="r1" onPick={vi.fn()} hasImage />);
    expect(screen.getAllByText(/透明度\s*\d+%/).length).toBe(3); // 背景 + 2 条历史图层
    expect(screen.getByTestId("visible-r2").getAttribute("title")).toContain("显示");
    expect(screen.getByTestId("lock-r2").getAttribute("aria-label")).toContain("锁定");
  });

  it("@s1 列出图层并可选中", () => {
    const onPick = vi.fn();
    render(<LayerPanel history={history} activeId="r1" onPick={onPick} />);
    expect(screen.getByText("背景图层")).toBeTruthy();
    expect(screen.getByText("adjust")).toBeTruthy();
    fireEvent.click(screen.getByTestId("layer-r2"));
    expect(onPick).toHaveBeenCalledWith("r2");
  });

  it("@s2 可见性/锁定/顺序/透明度可操作且跨刷新保留", () => {
    const { unmount } = render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    const vis = screen.getByTestId("visible-r2") as HTMLInputElement;
    fireEvent.click(vis);
    expect(vis.checked).toBe(false);
    fireEvent.click(screen.getByTestId("lock-r2"));
    fireEvent.change(screen.getByTestId("opacity-r2"), { target: { value: "40" } });
    fireEvent.click(screen.getByTestId("up-r2"));
    const saved = localStorage.getItem("retouch.layers");
    expect(saved).toContain("r2");
    expect(saved).toContain("40");

    unmount();
    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    expect((screen.getByTestId("visible-r2") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("opacity-r2") as HTMLInputElement).value).toBe("40");
  });

  it("@s3 撤销/重做按最新在前的历史顺序切换，首尾禁用", () => {
    const onPick = vi.fn();
    render(<LayerPanel history={history} activeId="r2" onPick={onPick} />);
    const undo = screen.getByTestId("layer-undo") as HTMLButtonElement;
    const redo = screen.getByTestId("layer-redo") as HTMLButtonElement;
    expect(undo.disabled).toBe(false);  // 最新结果可撤销到上一版
    expect(redo.disabled).toBe(true);   // 最新结果无重做目标
    fireEvent.click(undo);
    expect(onPick).toHaveBeenCalledWith("r1");
  });

  it("@s6 docVersion 变化重新拉取服务端文档（快照 revision 同步）", async () => {
    const client = await import("../api/client");
    vi.clearAllMocks();
    const fetchDoc = client.fetchLayerDoc as unknown as ReturnType<typeof vi.fn>;
    fetchDoc.mockResolvedValue({ image_id: "img-1", revision: 5, history_seq: 1, layers: [] });
    const { rerender } = render(<LayerPanel history={history} activeId="r2"
                                             onPick={vi.fn()} imageId="img-1" docVersion={0} />);
    await waitFor(() => expect(fetchDoc).toHaveBeenCalledTimes(1));
    rerender(<LayerPanel history={history} activeId="r2" onPick={vi.fn()}
                         imageId="img-1" docVersion={1} />);
    await waitFor(() => expect(fetchDoc).toHaveBeenCalledTimes(2));
  });

  it("@s4 新结果进入历史后自动补进图层树", () => {
    const { rerender } = render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    expect(screen.queryByTestId("layer-r3")).toBeNull();
    rerender(<LayerPanel history={[...history, { result_id: "r3", tool: "recolor", ts: 3 }]}
                         activeId="r2" onPick={vi.fn()} />);
    expect(screen.getByTestId("layer-r3")).toBeTruthy();
  });

  it("@s7 每行结果图层展示带 JWT 拉取的缩略图", async () => {
    vi.clearAllMocks();
    vi.mocked(client.fetchResultUrl).mockImplementation(async (id: string) => `blob:${id}`);
    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    const thumb = await screen.findByTestId("thumb-r2") as HTMLImageElement;
    expect(thumb.getAttribute("src")).toBe("blob:r2");
    expect(client.fetchResultUrl).toHaveBeenCalledWith("r2");
    expect(screen.queryByTestId("thumb-base")).toBeNull();
  });

  it("@s8 缩略图加载失败不阻断图层行", async () => {
    vi.mocked(client.fetchResultUrl).mockRejectedValueOnce(new Error("401"));
    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    await waitFor(() => expect(screen.queryByTestId("thumb-r2")).toBeNull());
    expect(screen.getByTestId("layer-r2")).toBeTruthy();
  });

  it("@s5 图层属性变化通知画布", () => {
    const onLayersChange = vi.fn();
    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()}
                       onLayersChange={onLayersChange} />);
    fireEvent.click(screen.getByTestId("visible-r2"));
    expect(onLayersChange).toHaveBeenCalled();
    const payload = onLayersChange.mock.calls.at(-1)?.[0] as Array<{ id: string; visible: boolean }>;
    expect(payload.find((l) => l.id === "r2")?.visible).toBe(false);
  });

  it("@b1 锁定的图层不可调透明度", () => {
    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    fireEvent.click(screen.getByTestId("lock-r2"));
    const op = screen.getByTestId("opacity-r2") as HTMLInputElement;
    expect(op.disabled).toBe(true);
  });

  it("@b2 撤销排在未完成写回之后，避免 revision 409", async () => {
    vi.clearAllMocks();
    let releasePut: ((value: Awaited<ReturnType<typeof client.putLayerDoc>>) => void) | null = null;
    vi.mocked(client.fetchLayerDoc).mockResolvedValue({
      image_id: "img-1", revision: 0, history_seq: 0,
      layers: [
        { id: "base", visible: true, locked: false, opacity: 1 },
        { id: "r2", visible: true, locked: false, opacity: 1 },
        { id: "r1", visible: true, locked: false, opacity: 1 },
      ],
    });
    vi.mocked(client.putLayerDoc).mockImplementation(
      () => new Promise<Awaited<ReturnType<typeof client.putLayerDoc>>>((resolve) => {
        releasePut = resolve;
      })
    );
    vi.mocked(client.layerUndo).mockResolvedValue({
      image_id: "img-1", revision: 2, history_seq: 0,
      layers: [{ id: "base", visible: true, locked: false, opacity: 1 }],
    });

    render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()}
                       imageId="img-1" docVersion={0} />);
    await waitFor(() => expect(client.putLayerDoc).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId("layer-undo"));
    expect(client.layerUndo).not.toHaveBeenCalled();

    act(() => releasePut?.({ image_id: "img-1", revision: 1, history_seq: 0, layers: [] }));
    await waitFor(() => expect(client.layerUndo).toHaveBeenCalledTimes(1));
  });
});
