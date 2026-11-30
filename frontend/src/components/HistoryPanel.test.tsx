import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import HistoryPanel from "./HistoryPanel";

vi.mock("../api/client", () => ({
  listHistory: vi.fn(),
  fetchResultUrl: vi.fn(),
}));

import * as api from "../api/client";

const listHistory = api.listHistory as unknown as ReturnType<typeof vi.fn>;
const fetchResultUrl = api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listHistory.mockResolvedValue([]);
  fetchResultUrl.mockResolvedValue("blob:result-1");
});

describe("HistoryPanel（@f2）", () => {
  it("拉取并渲染历史条目，点击条目取回结果图并回调", async () => {
    // client.listHistory() 已解包后端 {history:[...]}，此处 mock 其返回值。
    listHistory.mockResolvedValue([
      { ts: 1700000000, tool: "background_replace", image_id: "img-1", result_id: "res-abc12345", meta: {} },
      { ts: 1699999000, tool: "text_to_image", image_id: null, result_id: "res-def67890", meta: { mode: "generate" } },
    ]);
    const onPick = vi.fn();
    render(<HistoryPanel onPick={onPick} />);

    expect(await screen.findByText(/background_replace/)).toBeTruthy();
    expect(screen.getByText(/text_to_image/)).toBeTruthy();

    fireEvent.click(screen.getByText(/background_replace/));
    await waitFor(() => expect(fetchResultUrl).toHaveBeenCalledWith("res-abc12345"));
    expect(onPick).toHaveBeenCalledWith("res-abc12345", "blob:result-1");
  });

  it("空历史显示显式空态", async () => {
    render(<HistoryPanel onPick={() => {}} />);
    expect(await screen.findByText(/暂无历史记录/)).toBeTruthy();
  });

  it("加载失败显示错误态，重试可再次拉取", async () => {
    listHistory.mockRejectedValueOnce(new Error("网络异常")).mockResolvedValueOnce([]);
    render(<HistoryPanel onPick={() => {}} />);

    expect(await screen.findByText(/历史加载失败/)).toBeTruthy();
    fireEvent.click(screen.getByText("重试"));
    await waitFor(() => expect(listHistory).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/暂无历史记录/)).toBeTruthy();
  });

  it("容错：缺少 result_id 或 tool 的条目不渲染", async () => {
    listHistory.mockResolvedValue([
      { ts: 1700000000, tool: "erase", meta: {} },
      { ts: 1700000001, result_id: "res-ok", meta: {} },
      { ts: "bad", tool: "recolor", result_id: "res-ts-bad", meta: {} },
    ]);
    render(<HistoryPanel onPick={() => {}} />);
    expect(await screen.findByText(/recolor/)).toBeTruthy();
    expect(screen.queryByText(/erase/)).toBeNull();
  });
});
