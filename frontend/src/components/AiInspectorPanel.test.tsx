import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AiInspectorPanel from "./AiInspectorPanel";

vi.mock("../api/client", () => ({
  listBgAssets: vi.fn(async () => [
    { asset_id: "bg-1", url: "blob:bg1", width: 800, height: 600, filename: "白底.png" },
  ]),
  fetchAssetUrl: vi.fn(async () => "blob:thumb-bg1"),
}));

const onRun = vi.fn(async () => undefined);
const onExample = vi.fn();

describe("AiInspectorPanel（@e3/@e4）", () => {
  it("@e3 AI 对话执行后写回画布", async () => {
    render(<AiInspectorPanel imageId="img-1" onRun={onRun} onExample={onExample} />);
    fireEvent.change(screen.getByTestId("ai-prompt"), { target: { value: "换白底" } });
    fireEvent.click(screen.getByTestId("ai-run"));
    await waitFor(() => expect(onRun).toHaveBeenCalledWith("background_replace", expect.objectContaining({ prompt: "换白底" })));
  });

  it("@e4 素材是独立最小图层：点击调用 bg_asset_id 加层", async () => {
    render(<AiInspectorPanel imageId="img-1" onRun={onRun} onExample={onExample} />);
    fireEvent.click(screen.getByTestId("ai-tab-assets"));
    await waitFor(() => expect(screen.getByTestId("ai-asset-bg-1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("ai-asset-bg-1"));
    await waitFor(() => expect(onRun).toHaveBeenCalledWith("background_replace", { bg_asset_id: "bg-1", prompt: "" }));
    expect(screen.getByTestId("ai-chat").textContent).toContain("素材图层");
  });

  it("@e4 模板是多图层叠加：点击产出多条图层并应用 prompt", async () => {
    render(<AiInspectorPanel imageId="img-1" onRun={onRun} onExample={onExample} />);
    fireEvent.click(screen.getByTestId("ai-tab-templates"));
    const items = screen.getAllByTestId(/^ai-template-/);
    expect(items.length).toBeGreaterThan(1);
    fireEvent.click(items[0]);
    await waitFor(() => expect(onRun).toHaveBeenCalledTimes(3));
    expect(onExample).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("ai-chat").textContent).toContain("3 个独立图层");
  });
});
