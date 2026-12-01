import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import App from "./App";

// 首屏竞态回归：登录写入 token 前不得发起需要鉴权的工具清单请求。
vi.mock("./api/client", () => ({
  login: vi.fn(),
  listTools: vi.fn(),
  listBgAssets: vi.fn(async () => []),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  runTool: vi.fn(),
  streamBackgroundReplace: vi.fn(),
  listHistory: vi.fn(),
  fetchResultUrl: vi.fn(),
  createBatch: vi.fn(),
  fetchBatchZip: vi.fn(),
  fetchUsage: vi.fn(),
  fetchMyPlan: vi.fn(),
  fetchLayerDoc: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  putLayerDoc: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  snapshotLayers: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  layerUndo: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  layerRedo: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  resultUrl: vi.fn(() => ""),
  DELIVERY_RATIOS: ["1:1"],
}));

import * as api from "./api/client";

const login = api.login as unknown as ReturnType<typeof vi.fn>;
const listTools = api.listTools as unknown as ReturnType<typeof vi.fn>;
const listHistory = api.listHistory as unknown as ReturnType<typeof vi.fn>;
const fetchUsage = api.fetchUsage as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  listTools.mockResolvedValue([]);
  listHistory.mockResolvedValue([]);
  fetchUsage.mockResolvedValue({ plan: "free", limit: 100, used: 0, remaining: 100 });
  (api.fetchMyPlan as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ plan: "free", version: 0 });
});

describe("App 首屏鉴权顺序（401 回归）", () => {
  it("登录完成前不调用工具清单，登录后再加载", async () => {
    let resolveLogin!: () => void;
    login.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = () => resolve({ access_token: "token-1", token_type: "bearer" });
      })
    );

    render(<App />);
    await waitFor(() => expect(login).toHaveBeenCalledWith("demo", "demo1234"));
    expect(listTools).not.toHaveBeenCalled();

    await act(async () => {
      resolveLogin();
    });
    await waitFor(() => expect(listTools).toHaveBeenCalled());
    expect(screen.getByText(/批量面板/)).toBeTruthy();
    expect(screen.getByText("历史记录")).toBeTruthy();
  });

  it("首屏展示图层面板（含撤销/重做）", async () => {
    login.mockResolvedValue({ access_token: "token-3", token_type: "bearer" });
    listHistory.mockResolvedValue([
      { result_id: "rh1", tool: "background_replace", ts: 1 },
    ]);
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("layer-undo")).toBeTruthy());
    expect(screen.getByText("背景图层")).toBeTruthy();
  });

  it("套餐变更后提示重新登录", async () => {
    localStorage.setItem("retouch.plan", "free:0");
    login.mockResolvedValue({ access_token: "token-4", token_type: "bearer" });
    (api.fetchMyPlan as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      plan: "pro", version: 1,
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText(/套餐已更新为 pro/)).toBeTruthy());
  });

  it("首屏展示当前套餐与剩余额度", async () => {
    login.mockResolvedValue({ access_token: "token-2", token_type: "bearer" });
    fetchUsage.mockResolvedValue({ plan: "pro", limit: 300, used: 1, remaining: 299 });
    render(<App />);
    await waitFor(() => expect(screen.getByText(/pro · 剩余 299\/300/)).toBeTruthy());
  });
});
