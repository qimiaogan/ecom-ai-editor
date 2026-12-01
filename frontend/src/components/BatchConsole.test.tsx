import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import BatchConsole from "./BatchConsole";
import type { Tool } from "../types";

// @b3 happy-path 仅以 mock api 验证：测试不触真实后端、不依赖网络。
const ERASE: Tool = {
  name: "erase",
  label: "擦除",
  description: "擦除区域",
  category: "region",
  queued: true,
  cost_tier: "standard",
  params: [],
};

vi.mock("../api/client", () => ({
  listTools: vi.fn(),
  createBatch: vi.fn(),
  fetchBatchZip: vi.fn(),
  DELIVERY_RATIOS: ["1:1", "3:4"],
}));

import * as api from "../api/client";

const listTools = api.listTools as unknown as ReturnType<typeof vi.fn>;
const createBatch = api.createBatch as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listTools.mockResolvedValue([ERASE]);
  createBatch.mockResolvedValue({ zip_id: "z1" });
});

describe("BatchConsole 守卫（@s2/@s3/@b1/@b2）", () => {
  it("@s2 / @b1 空选点击运行：不调用 createBatch 且显示「请至少选择 1 张图片」", async () => {
    render(<BatchConsole images={[{ id: "a", url: "u" }]} />);
    await waitFor(() => expect(listTools).toHaveBeenCalled());
    // 选工具使「批量执行」按钮渲染（按钮在 current 块内）
    fireEvent.click(screen.getByText(ERASE.label));
    fireEvent.click(await screen.findByText("批量执行"));

    const err = await screen.findByText(/批量失败/);
    expect(err.textContent).toContain("请至少选择 1 张图片");
    expect(createBatch).not.toHaveBeenCalled();
  });

  it("@s3 / @b2 选中 >50 点击运行：不调用 createBatch 且显示上限提示", async () => {
    const images = Array.from({ length: 55 }, (_, i) => ({ id: `id${i}`, url: "u" }));
    render(<BatchConsole images={images} />);
    await waitFor(() => expect(listTools).toHaveBeenCalled());
    fireEvent.click(screen.getByText(ERASE.label));
    await screen.findByText("批量执行");

    // 勾选前 51 张，越过 MAX_BATCH=50
    const cells = screen.getAllByTitle(/^id/);
    for (let i = 0; i < 51; i++) fireEvent.click(cells[i]);

    fireEvent.click(screen.getByText("批量执行"));

    const err = await screen.findByText(/批量失败/);
    expect(err.textContent).toContain("单次最多 50 张");
    expect(createBatch).not.toHaveBeenCalled();
  });
});

describe("BatchConsole 合法路径（@s4）", () => {
  it("@s4 合法选中 + 已选工具：调用 createBatch 且入参正确", async () => {
    const onDone = vi.fn();
    render(<BatchConsole images={[{ id: "a", url: "u" }]} onDone={onDone} />);
    await waitFor(() => expect(listTools).toHaveBeenCalled());

    // 选图
    fireEvent.click(screen.getByTitle("a"));
    // 选工具（按钮文本为 tool.label）
    fireEvent.click(screen.getByText(ERASE.label));
    // 执行
    fireEvent.click(await screen.findByText("批量执行"));

    await waitFor(() => expect(createBatch).toHaveBeenCalledTimes(1));
    const arg = createBatch.mock.calls[0][0];
    expect(arg.image_ids).toEqual(["a"]);
    expect(arg.tool).toBe("erase");
    expect(arg.ratios).toBeNull(); // 未勾选尺寸 → null（@b5）
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });
});

describe("BatchConsole 工具栏联动（设计稿）", () => {
  it("addRequest 变化时把当前画布图片加入选中集合", async () => {
    render(
      <BatchConsole
        images={[{ id: "a", url: "u" }, { id: "b", url: "u2" }]}
        addRequest={{ ids: ["b"], seq: 1 }}
      />
    );
    await waitFor(() => expect(screen.getByText("图片（1）")).toBeTruthy());
    fireEvent.click(screen.getByText(ERASE.label));
    fireEvent.click(await screen.findByText("批量执行"));
    await waitFor(() => expect(createBatch.mock.calls[0][0].image_ids).toEqual(["b"]));
  });

  it("addRequest 一次可加入多张图片", async () => {
    render(
      <BatchConsole
        images={[{ id: "a", url: "u" }, { id: "b", url: "u2" }]}
        addRequest={{ ids: ["a", "b"], seq: 1 }}
      />
    );
    await waitFor(() => expect(screen.getByText("图片（2）")).toBeTruthy());
    fireEvent.click(screen.getByText(ERASE.label));
    fireEvent.click(await screen.findByText("批量执行"));
    await waitFor(() => expect(createBatch.mock.calls[0][0].image_ids).toEqual(["a", "b"]));
  });

  it("“添加图片”按钮调用外层上传入口", () => {
    const onAddImages = vi.fn();
    render(<BatchConsole images={[]} onAddImages={onAddImages} />);
    fireEvent.click(screen.getByText("添加图片"));
    expect(onAddImages).toHaveBeenCalledTimes(1);
  });
});
