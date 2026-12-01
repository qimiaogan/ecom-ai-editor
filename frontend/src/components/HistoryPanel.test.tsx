import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import HistoryPanel from "./HistoryPanel";

vi.mock("../api/client", () => ({
  listHistory: vi.fn(),
  fetchResultUrl: vi.fn(),
}));

import * as api from "../api/client";

const listHistory = api.listHistory as unknown as ReturnType<typeof vi.fn>;

describe("HistoryPanel 刷新（E2E 回归）", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listHistory.mockResolvedValue([]);
  });

  it("工具产出后 refreshKey 变化必须重新拉取历史", async () => {
    const { rerender } = render(<HistoryPanel refreshKey={0} onPick={() => undefined} />);
    await waitFor(() => expect(listHistory).toHaveBeenCalledTimes(1));
    rerender(<HistoryPanel refreshKey={1} onPick={() => undefined} />);
    await waitFor(() => expect(listHistory).toHaveBeenCalledTimes(2));
  });
});
