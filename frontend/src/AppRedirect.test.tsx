import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "./App";

vi.mock("./api/client", () => ({
  fetchMe: vi.fn(async () => ({ username: "demo", is_admin: false })),
  currentUser: vi.fn(() => "demo"),
  login: vi.fn(async () => "token"),
  clearToken: vi.fn(),
  fetchUsage: vi.fn(async () => ({ plan: "free", limit: 100, used: 0, remaining: 100 })),
  fetchMyPlan: vi.fn(async () => ({ plan: "free", version: 0 })),
  fetchHealth: vi.fn(async () => ({ status: "ok", provider: "mock" })),
  listTools: vi.fn(async () => []),
  listHistory: vi.fn(async () => []),
  listBgAssets: vi.fn(async () => []),
  fetchAssetUrl: vi.fn(async () => "blob:asset"),
  uploadImage: vi.fn(async () => "img-1"),
  fetchImageUrl: vi.fn(async () => "blob:img"),
  fetchResultUrl: vi.fn(async () => "blob:res"),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  runTool: vi.fn(),
  createBatch: vi.fn(),
  fetchBatchZip: vi.fn(),
  fetchCmsMaterials: vi.fn(async () => ({ items: [] })),
  cmsAssetUrl: vi.fn((id: string) => `/api/cms/assets/${id}`),
  adminCampaigns: vi.fn(async () => ({ items: [] })),
  adminMaterials: vi.fn(async () => ({ items: [] })),
  adminAudit: vi.fn(async () => ({ items: [] })),
  listUserAssets: vi.fn(async () => ({ items: [] })),
  listTemplates: vi.fn(async () => ({ items: [] })),
  listFavorites: vi.fn(async () => ({ items: [] })),
  listRecycle: vi.fn(async () => ({ items: [] })),
  createUserAsset: vi.fn(async () => ({ id: "ua-1" })),
  getProviderConfig: vi.fn(() => ({ provider: null, apiKey: null })),
  setProviderConfig: vi.fn(),
  clearProviderConfig: vi.fn(),
  fetchLayerDoc: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  putLayerDoc: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  snapshotLayers: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  layerUndo: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  layerRedo: vi.fn(async () => ({ layers: [], revision: 0, history_seq: 0 })),
  resultUrl: vi.fn(() => ""),
  DELIVERY_RATIOS: ["1:1"],
}));

describe("唯一编辑器入口", () => {
  it("@redirect /design 透传查询参数重定向到 /editor，且只渲染一套工作台", async () => {
    window.history.pushState({}, "", "/design?template=ling-1&prompt=%E7%A4%BC%E7%9B%92");
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe("/editor"));
    expect(window.location.search).toContain("template=ling-1");
    expect(screen.getByTestId("ed-canvas-stage")).toBeTruthy();
    expect(document.querySelector(".tl-page")).toBeNull();
  });
});
