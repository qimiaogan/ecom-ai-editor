import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LayerPanel from "./LayerPanel";
import type { HistoryItem } from "../types";

const history: HistoryItem[] = [
  { result_id: "r1", tool: "background_replace", ts: 1 },
  { result_id: "r2", tool: "adjust", ts: 2 },
];

describe("LayerPanel", () => {
  beforeEach(() => localStorage.clear());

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

  it("@s3 撤销/重做按钮按历史顺序切换，首尾禁用", () => {
    const onPick = vi.fn();
    render(<LayerPanel history={history} activeId="r1" onPick={onPick} />);
    const undo = screen.getByTestId("layer-undo") as HTMLButtonElement;
    const redo = screen.getByTestId("layer-redo") as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
    expect(redo.disabled).toBe(false);
    fireEvent.click(redo);
    expect(onPick).toHaveBeenCalledWith("r2");
  });

  it("@s4 新结果进入历史后自动补进图层树", () => {
    const { rerender } = render(<LayerPanel history={history} activeId="r2" onPick={vi.fn()} />);
    expect(screen.queryByTestId("layer-r3")).toBeNull();
    rerender(<LayerPanel history={[...history, { result_id: "r3", tool: "recolor", ts: 3 }]}
                         activeId="r2" onPick={vi.fn()} />);
    expect(screen.getByTestId("layer-r3")).toBeTruthy();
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
});
