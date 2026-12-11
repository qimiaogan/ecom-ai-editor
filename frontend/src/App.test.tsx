import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, act, within } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import EditorPage from "./pages/EditorPage";

// /editor 已废弃为重定向；本文件锁定 EditorPage 组件自身的能力（工具/历史/批量/翻转等），
// 路由重定向契约单独在 AppRedirect.test.tsx 验证。
const renderEditor = () => render(<BrowserRouter><EditorPage /></BrowserRouter>);

/** 页面右键菜单打开成品预览：模板稿的预览入口（取代旧「整图」tab）。 */
const openPagePreview = (pageId = "p1") => {
  fireEvent.click(screen.getByTestId("inspector-pages-tab"));
  fireEvent.contextMenu(screen.getByTestId(`page-item-${pageId}`));
  fireEvent.click(screen.getByTestId("page-menu-preview"));
};

// 图层稿测试只验证图层列表控件与模式切换：jsdom 无 canvas/konva 能力，统一桩掉。
vi.mock("./lib/blankCanvas", () => ({
  createBlankCanvasFile: vi.fn(async () => new File(["x"], "blank.png", { type: "image/png" })),
}));
vi.mock("./components/TrueLayerCanvas", () => ({
  default: () => <div data-testid="ed-true-canvas-mock" />,
  TEMPLATE_LAYER_MIME: "application/x-rb-template-layer",
}));

// 结果图切换由工具控制台驱动；测试中直接暴露两个入口，便于锁定 blob URL 生命周期。
vi.mock("./components/ToolConsole", () => ({
  default: ({ onResult, examplePrompt, selectedAssetId, initialTool }: {
    onResult: (id: string | null) => void;
    examplePrompt?: { text: string; seq: number } | null;
    selectedAssetId?: string | null;
    initialTool?: string | null;
  }) => (
    <div>
      <button data-testid="result-r1" onClick={() => onResult("r1")}>r1</button>
      <button data-testid="result-r2" onClick={() => onResult("r2")}>r2</button>
      <span data-testid="tool-example">{examplePrompt?.text || ""}</span>
      <span data-testid="tool-initial">{initialTool || ""}</span>
      <span data-testid="tool-asset">{selectedAssetId || ""}</span>
    </div>
  ),
}));

// 首屏竞态回归：登录写入 token 前不得发起需要鉴权的工具清单请求。
vi.mock("./api/client", () => ({
  login: vi.fn(),
  clearToken: vi.fn(),
  fetchHealth: vi.fn(),
  listTools: vi.fn(),
  listBgAssets: vi.fn(async () => []),
  fetchAssetUrl: vi.fn(async () => "blob:asset"),
  uploadImage: vi.fn(),
  fetchImageUrl: vi.fn(async () => "blob:space-image"),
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
  currentUser: vi.fn(() => "demo"),
  fetchMe: vi.fn(async () => ({ username: "demo", is_admin: false })),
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
  // 真图层稿（与整图并存）：模板套用 + 文档读写。
  fetchLayerDocument: vi.fn(async () => ({
    image_id: "img-1", revision: 0, history_seq: 0,
    pages: [{ id: "p1", name: "页1", width: 800, height: 800, background: "#fff", layers: [] }],
  })),
  updateLayerDocument: vi.fn(async (_id: string, pages: unknown, revision: number) => ({
    image_id: "img-1", revision: revision + 1, history_seq: 0, pages,
  })),
  previewLayerDocument: vi.fn(async () => "blob:preview"),
  exportLayerPreviewBlob: vi.fn(async () => new Blob(["x"], { type: "image/png" })),
  applyTemplate: vi.fn(async () => ({
    image_id: "img-1", revision: 1, history_seq: 0,
    pages: [{ id: "p1", name: "页1", width: 800, height: 800, background: "#fff", layers: [
      { id: "l1", type: "text", name: "文案1", src: null, content: "店铺活动", x: 0, y: 0,
        width: 100, height: 30, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" },
    ] }],
  })),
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
  window.history.pushState({}, "", "/editor");
  listTools.mockResolvedValue([]);
  listHistory.mockResolvedValue([]);
  (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-1");
  URL.createObjectURL = vi.fn(() => "blob:upload") as unknown as typeof URL.createObjectURL;
  fetchUsage.mockResolvedValue({ plan: "free", limit: 100, used: 0, remaining: 100 });
  (api.fetchHealth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ status: "ok", provider: "mock" });
  (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:default");
  (api.fetchMyPlan as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ plan: "free", version: 0 });
});

afterEach(() => {
  window.history.pushState({}, "", "/");
});

describe("App 首页路由", () => {
  it("根路径渲染工作台式首页", () => {
    window.history.pushState({}, "", "/");
    render(<App />);
    expect(document.querySelector(".home-page")).toBeTruthy();
  });

  it("@s1 管理员才看到管理入口（来自服务端 /auth/me）", async () => {
    (api.fetchMe as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ username: "admin", is_admin: true });
    window.history.pushState({}, "", "/");
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("home-admin-entry")).toBeTruthy());
  });
});

describe("App 管理页守卫", () => {
  it("@s1 非管理员访问 /admin 跳回首页", async () => {
    (api.fetchMe as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ username: "demo", is_admin: false });
    window.history.pushState({}, "", "/admin");
    render(<App />);
    await waitFor(() => expect(document.querySelector(".home-page")).toBeTruthy());
    expect(document.querySelector(".admin-page")).toBeNull();
  });

  it("@s1 管理员访问 /admin 渲染管理页", async () => {
    (api.fetchMe as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ username: "admin", is_admin: true });
    window.history.pushState({}, "", "/admin");
    render(<App />);
    await waitFor(() => expect(document.querySelector(".admin-page")).toBeTruthy());
    (api.fetchMe as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ username: "demo", is_admin: false });
  });
});

describe("App 工作台修图直达", () => {
  it("@s2 读取 URL 的 tool/prompt 并传给工具控制台", async () => {
    window.history.pushState({}, "", "/editor?tool=erase&prompt=%E7%A7%BB%E9%99%A4%E6%9D%82%E7%89%A9");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("tool-initial").textContent).toBe("erase"));
    expect(screen.getByTestId("tool-example").textContent).toBe("移除杂物");
  });

  it("@n3 素材卡进工作台：模板参考层 + prompt 预填 + 默认换背景", async () => {
    window.history.pushState({}, "", "/editor?template=beauty-flatlay&prompt=%E7%BE%8E%E5%A6%86%E7%A7%8D%E8%8D%89%E5%B9%B3%E9%93%BA");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("tool-example").textContent).toContain("美妆种草平铺"));
    expect(screen.getByTestId("tool-initial").textContent).toBe("background_replace");
    const ref = screen.getByTestId("template-reference");
    expect(ref.querySelector("img")?.getAttribute("src")).toContain("/templates-real/beauty-flatlay.png");
  });

  it("@s7-reg 上传图片自动登记进我的空间", async () => {
    renderEditor();
    const input = screen.getByTestId("upload-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "商品图.png", { type: "image/png" })] } });
    await waitFor(() => expect(api.createUserAsset).toHaveBeenCalledWith(expect.objectContaining({
      source: "upload", name: "商品图.png", ref_asset_id: "img-1",
    })));
  });

  it("@s7-reg 工具产出结果自动登记进我的空间", async () => {
    renderEditor();
    fireEvent.click(await screen.findByTestId("result-r1"));
    await waitFor(() => expect(api.createUserAsset).toHaveBeenCalledWith(expect.objectContaining({
      source: "result", ref_asset_id: "r1",
    })));
  });

  it("@e2 画布工具条常驻 5 个非 AI 工具", async () => {
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-tools");
    renderEditor();
    const input = screen.getByTestId("upload-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    await waitFor(() => {
      for (const name of ["裁剪", "水平翻转", "垂直翻转", "旋转 90 度", "放大两倍"]) {
        expect(document.querySelector(`.canvas-actions button[aria-label="${name}"]`)).toBeTruthy();
      }
    });
  });

  it("@ui 底部工作区页签与重复素材面板已移除", () => {
    renderEditor();
    expect(document.querySelector(".workspace-tabs")).toBeNull();
    expect(document.getElementById("batch-panel")).toBeNull();
    expect(document.getElementById("asset-panel")).toBeNull();
  });

  it("@e3 AI tab 执行后写回画布结果", async () => {
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-ai");
    (api.runTool as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ result_id: "ai-r1" });
    (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:ai-result");
    renderEditor();
    const input = screen.getByTestId("upload-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    await waitFor(() => expect((api.uploadImage as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalled());
    fireEvent.click(await screen.findByTestId("ed-left-ai"));
    fireEvent.change(await screen.findByTestId("ai-prompt"), { target: { value: "换白底" } });
    const aiRun = screen.getByTestId("ai-run") as HTMLButtonElement;
    await waitFor(() => expect(aiRun.disabled).toBe(false));
    fireEvent.click(aiRun);
    await waitFor(() => expect(api.runTool).toHaveBeenCalledWith("background_replace", "img-ai", expect.objectContaining({ prompt: "换白底" })));
    await waitFor(() => expect(screen.getByTestId("canvas-after")).toBeTruthy());
  });

  it("@e1 画布工具条点击非 AI 工具后立即显示结果", async () => {
    (api.runTool as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ result_id: "canvas-r1" });
    (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:canvas-result");
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-canvas");
    renderEditor();
    const input = screen.getByTestId("upload-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    const flipBtn = await screen.findByRole("button", { name: "水平翻转" });
    await waitFor(() => expect((flipBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(flipBtn);
    await waitFor(() => expect(api.runTool).toHaveBeenCalledWith("flip_horizontal", "img-canvas", {}));
    await waitFor(() => expect(screen.getByTestId("canvas-after")).toBeTruthy());
    // 滑杆是 before 遮罩宽度：0 表示结果图完整可见
    expect(document.querySelector('[aria-label="修前修后对比"]')).toBeTruthy();
  });
});

describe("App 首屏鉴权顺序（401 回归）", () => {
  it("登录完成前不挂载历史面板（避免空 token 请求 401）", async () => {
    let resolveLogin!: () => void;
    login.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = () => resolve({ access_token: "token-hist", token_type: "bearer" });
      })
    );
    const listHistorySpy = listHistory as unknown as ReturnType<typeof vi.fn>;

    renderEditor();
    await waitFor(() => expect(login).toHaveBeenCalled());
    expect(document.getElementById("history-panel")?.textContent).toBe("");
    expect(listHistorySpy).not.toHaveBeenCalled();

    await act(async () => { resolveLogin(); });
    await waitFor(() => expect(listHistorySpy).toHaveBeenCalled());
  });

  it("登录完成前不发起鉴权请求，登录后再加载历史", async () => {
    let resolveLogin!: () => void;
    login.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = () => resolve({ access_token: "token-1", token_type: "bearer" });
      })
    );

    renderEditor();
    await waitFor(() => expect(login).toHaveBeenCalledWith("demo", "demo1234"));
    expect(listHistory).not.toHaveBeenCalled();
    expect(api.fetchUsage).not.toHaveBeenCalled();

    await act(async () => {
      resolveLogin();
    });
    await waitFor(() => expect(listHistory).toHaveBeenCalled());
    expect(screen.getByText("历史记录")).toBeTruthy();
  });

  it("首屏无图片时不显示历史残留图层，显示图层空态", async () => {
    login.mockResolvedValue({ access_token: "token-3", token_type: "bearer" });
    listHistory.mockResolvedValue([
      { result_id: "rh1", tool: "background_replace", ts: 1 },
    ]);
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("layer-panel-empty")).toBeTruthy());
    expect(screen.queryByTestId("layer-rh1")).toBeNull();
    expect(screen.queryByText("背景图层")).toBeNull();
  });

  it("@s2 点击图层只选中不切换画布结果", async () => {
    login.mockResolvedValue({ access_token: "token-stack", token_type: "bearer" });
    listHistory.mockResolvedValue([
      { result_id: "r2", tool: "adjust", ts: 2 },
      { result_id: "r1", tool: "background_replace", ts: 1 },
    ]);
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-stack");
    const fetchResult = api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>;
    fetchResult.mockImplementation(async (id: string) => `blob:${id}`);
    renderEditor();
    const input = screen.getByTestId("upload-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "p.png", { type: "image/png" })] } });
    await waitFor(() => expect(screen.getByTestId("layer-r2")).toBeTruthy()); // 等历史结果层加载
    fireEvent.click(screen.getByTestId("result-r1")); // 初始结果 = r1
    await waitFor(() => expect(screen.getByTestId("canvas-after")).toBeTruthy());
    const before = (screen.getByTestId("canvas-after") as HTMLImageElement).getAttribute("src");
    fireEvent.click(screen.getByTestId("layer-r2"));
    await waitFor(() => expect(screen.getByTestId("layer-r2").className).toContain("active"));
    const after = (screen.getByTestId("canvas-after") as HTMLImageElement).getAttribute("src");
    expect(after).toBe(before); // 核心契约：点击图层不把画布切成那张结果图
  });

  it("免费模式不再提示套餐变更", async () => {
    localStorage.setItem("retouch.plan", "free:0");
    login.mockResolvedValue({ access_token: "token-4", token_type: "bearer" });
    (api.fetchMyPlan as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      plan: "pro", version: 1,
    });
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("result-r1")).toBeTruthy());
    expect(screen.queryByText(/套餐已更新为/)).toBeNull();
  });

  it("@s5 工作台不展示套餐与剩余额度", async () => {
    login.mockResolvedValue({ access_token: "token-2", token_type: "bearer" });
    fetchUsage.mockResolvedValue({ plan: "pro", limit: 300, used: 1, remaining: 299 });
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("result-r1")).toBeTruthy());
    expect(document.body.textContent).not.toMatch(/套餐|剩余/);
  });
});

describe("App 顶栏登录信息（用户反馈回归）", () => {
  it("工作台顶栏显示当前账号并提供登录入口", async () => {
    login.mockResolvedValue({ access_token: "token-auth-ui", token_type: "bearer" });
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("topbar-user").textContent).toContain("demo"));
    const link = screen.getByTestId("topbar-login") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/auth");
    expect(screen.getByTestId("topbar-logout").textContent).toContain("退出");
  });
});

describe("App 结果图 blob 生命周期（E2E 回归）", () => {
  it("切换结果时等新图就绪后再 revoke 旧 blob，避免 ERR_FILE_NOT_FOUND", async () => {
    const originalRevoke = URL.revokeObjectURL;
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL;
    login.mockResolvedValue({ access_token: "token-blob", token_type: "bearer" });
    const fetchResult = api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>;
    let resolveSecond!: (url: string) => void;
    fetchResult
      .mockResolvedValueOnce("blob:first")
      .mockReturnValueOnce(new Promise<string>((resolve) => { resolveSecond = resolve; }));

    try {
      renderEditor();
      await waitFor(() => expect(screen.getByTestId("result-r1")).toBeTruthy());
      fireEvent.click(screen.getByTestId("result-r1"));
      await waitFor(() => expect(fetchResult).toHaveBeenCalledWith("r1"));
      await waitFor(() => expect(revoke).not.toHaveBeenCalledWith("blob:first"));

      fireEvent.click(screen.getByTestId("result-r2"));
      await waitFor(() => expect(fetchResult).toHaveBeenCalledWith("r2"));
      // 新图尚未返回：此时旧 blob 仍被画布引用，绝不能提前释放。
      expect(revoke).not.toHaveBeenCalledWith("blob:first");

      await act(async () => { resolveSecond("blob:second"); });
      await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:first"));
    } finally {
      URL.revokeObjectURL = originalRevoke;
    }
  });
});

describe("App 免费模式工具产出", () => {
  it("单图产出与批量完成后不展示额度，只刷新历史/图层", async () => {
    login.mockResolvedValue({ access_token: "token-usage", token_type: "bearer" });
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("result-r1")).toBeTruthy());

    fireEvent.click(screen.getByTestId("result-r1"));
    await waitFor(() => expect(document.body.textContent).not.toMatch(/套餐|剩余/));
  });

  it("@s6 工作台有明确标注的本地静态赞助位", async () => {
    login.mockResolvedValue({ access_token: "token-sponsor", token_type: "bearer" });
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("result-r1")).toBeTruthy());
    const banner = screen.getByTestId("sponsor-banner");
    expect(banner.textContent).toContain("赞助");
    expect(banner.querySelector("img")?.getAttribute("src")).toContain("/ads/");
  });
});

describe("App 残留失效 token 自愈（真机 401 回归）", () => {
  it("本地 token 失效时清理并重新登录，不让工具清单拿到 401", async () => {
    localStorage.setItem("token", "invalid-token");
    login.mockResolvedValue({ access_token: "fresh-token", token_type: "bearer" });
    (api.fetchUsage as unknown as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error('401 {"detail":"invalid or missing token"}'))
      .mockResolvedValue({ plan: "free", limit: 100, used: 0, remaining: 100 });

    renderEditor();
    await waitFor(() => expect(api.clearToken).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(login).toHaveBeenCalledWith("demo", "demo1234"));
    await waitFor(() => expect(screen.getByText("历史记录")).toBeTruthy());
    expect(screen.queryByText(/工具清单加载失败/)).toBeNull();
  });

  it("套餐变更后的旧 token 也能验活识破（/billing/status 不校验 pv）", async () => {
    localStorage.setItem("token", "stale-plan-token");
    login.mockResolvedValue({ access_token: "fresh-token", token_type: "bearer" });
    // /billing/status 特例允许旧 token：它成功返回，不能作为"token 有效"的依据
    (api.fetchMyPlan as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValue({ plan: "pro", version: 5 });
    // 真正校验 pv 的 /usage 返回 401：必须清 token 并重新登录
    (api.fetchUsage as unknown as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error('401 {"detail":"token 已因套餐变更作废，请重新登录"}'))
      .mockResolvedValue({ plan: "free", limit: 100, used: 0, remaining: 100 });

    renderEditor();
    await waitFor(() => expect(api.clearToken).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(login).toHaveBeenCalledWith("demo", "demo1234"));
    await waitFor(() => expect(screen.getByText("历史记录")).toBeTruthy());
    expect(screen.queryByText(/历史加载失败/)).toBeNull();
  });
});

describe("App 我的空间中转与深链恢复", () => {
  it("空间页列出原图，点击卡片进入对应编辑空间", async () => {
    (api.listUserAssets as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [
      { id: "ua-1", name: "home.png", category: "上传", source: "upload",
        ref_asset_id: "img-1", created_at: 1 },
    ] });
    window.history.pushState({}, "", "/space");
    render(<App />);
    expect(await screen.findByTestId("space-card-img-1")).toBeTruthy();
    fireEvent.click(screen.getByTestId("space-card-img-1"));
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/editor?image=img-1"));
  });

  it("新建文件先上传登记再跳到指定编辑空间", async () => {
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-new");
    window.history.pushState({}, "", "/space");
    render(<App />);
    fireEvent.click(screen.getByTestId("space-create-file"));
    await waitFor(() => expect(api.uploadImage).toHaveBeenCalled());
    await waitFor(() => expect(api.createUserAsset).toHaveBeenCalled());
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/editor?image=img-new"));
  });

  it("/editor?image= 深链重新打开之前的文件继续编辑", async () => {
    (api.fetchImageUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:deep-link");
    window.history.pushState({}, "", "/editor?image=img-1");
    renderEditor();
    await waitFor(() => expect(api.fetchImageUrl).toHaveBeenCalledWith("img-1"));
    await waitFor(() => expect((screen.getByTestId("canvas-before") as HTMLImageElement).getAttribute("src"))
      .toBe("blob:deep-link"));
  });

  it("我的空间的模板中心入口进入模板列表页", async () => {
    window.history.pushState({}, "", "/space");
    render(<App />);
    const link = screen.getByText("模板中心").closest("a");
    expect(link?.getAttribute("href")).toBe("/templates");
    fireEvent.click(link as HTMLAnchorElement);
    await waitFor(() => expect(window.location.pathname).toBe("/templates"));
  });

  it("/editor?view=history 直接打开历史面板", async () => {
    window.history.pushState({}, "", "/editor?view=history");
    renderEditor();
    await waitFor(() => {
      const tab = screen.getByRole("tab", { name: "历史" });
      expect(tab.getAttribute("aria-selected")).toBe("true");
    });
  });
});

describe("统一侧边栏", () => {
  const LABELS = ["热门推荐", "模板中心", "我的空间", "素材库", "收藏夹", "回收站"];
  const PATHS = ["/", "/templates", "/space", "/library/assets", "/library/favorites", "/library/recycle"];

  it("各页面共用同一套侧边栏入口，点收藏夹/回收站后其余入口不消失", async () => {
    for (const path of PATHS) {
      window.history.pushState({}, "", path);
      const { unmount } = render(<App />);
      await waitFor(() => expect(screen.getAllByTestId("side-nav").length).toBeGreaterThan(0));
      const nav = screen.getAllByTestId("side-nav")[0];
      for (const label of LABELS) expect(nav.textContent).toContain(label);
      unmount();
    }
  });
});

describe("App /editor 左侧竖向按钮导航", () => {
  it("7 项竖向按钮常驻（团队暂去掉），工具带 AI 徽标，模板 role=tab 兼容", async () => {
    renderEditor();
    for (const k of ["templates", "text", "assets", "tools", "ai", "mine"]) {
      const btn = screen.getByTestId(`ed-left-${k}`);
      expect(btn.getAttribute("role")).toBe("tab");
      expect(btn.querySelector(".ed-nav-icon")).toBeTruthy();
      expect(btn.textContent?.trim().length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId("ed-left-tools").textContent).toContain("AI");
    expect(screen.getByRole("tab", { name: "模板" })).toBe(screen.getByTestId("ed-left-templates"));
    expect(screen.getByTestId("ed-panel-tools").hasAttribute("hidden")).toBe(false);
  });

  it("点击竖向按钮逐项切换左侧面板并同步选中态", async () => {
    renderEditor();
    const keys = ["templates", "text", "assets", "tools", "ai", "mine"];
    for (const k of keys) {
      fireEvent.click(screen.getByTestId(`ed-left-${k}`));
      await waitFor(() => expect(screen.getByTestId(`ed-panel-${k}`).hasAttribute("hidden")).toBe(false));
      expect(screen.getByTestId(`ed-left-${k}`).getAttribute("aria-selected")).toBe("true");
      for (const other of keys.filter((x) => x !== k))
        expect(screen.getByTestId(`ed-panel-${other}`).hasAttribute("hidden")).toBe(true);
    }
  });
});

describe("App /editor 文字素材库与画布样式栏", () => {
  it("文字 tab 展示素材库，点击素材在画布创建文字并显示顶部样式栏", async () => {
    renderEditor();
    fireEvent.click(screen.getByTestId("ed-left-text"));
    expect(screen.getByTestId("ed-text-search")).toBeTruthy();
    expect(screen.getByTestId("ed-text-group-基础文字")).toBeTruthy();
    expect(screen.getByTestId("ed-text-material-hero-sale")).toBeTruthy();
    fireEvent.click(screen.getByTestId("ed-text-material-hero-sale"));
    await waitFor(() => expect(screen.getByTestId("ed-canvas-text")).toBeTruthy());
    expect(screen.getByTestId("ed-canvas-text").textContent).toContain("爆款简洁纸品");
    expect(screen.getByTestId("ed-text-toolbar")).toBeTruthy();
  });

  it("双击画布文字进入 inplace 输入框，编辑后画布文字更新", async () => {
    renderEditor();
    fireEvent.click(screen.getByTestId("ed-left-text"));
    fireEvent.click(screen.getByTestId("ed-text-material-hero-sale"));
    const layer = await screen.findByTestId("ed-canvas-text");
    fireEvent.doubleClick(layer);
    const input = await screen.findByTestId("ed-canvas-text-input") as HTMLTextAreaElement;
    expect(input.value).toContain("爆款");
    fireEvent.change(input, { target: { value: "圣诞惊喜" } });
    await waitFor(() => expect(screen.getByTestId("ed-canvas-text").textContent).toContain("圣诞惊喜"));
  });

  it("富文本工具栏：对齐/竖排/透明度/格式刷控件齐全", async () => {
    renderEditor();
    fireEvent.click(screen.getByTestId("ed-left-text"));
    fireEvent.click(screen.getByTestId("ed-text-material-hero-sale"));
    await screen.findByTestId("ed-text-toolbar");
    expect(screen.getByTestId("ed-text-align-center")).toBeTruthy();
    expect(screen.getByTestId("ed-text-valign-middle")).toBeTruthy();
    expect(screen.getByTestId("ed-text-direction")).toBeTruthy();
    expect(screen.getByTestId("ed-text-opacity")).toBeTruthy();
    expect(screen.getByTestId("ed-text-ratio-lock")).toBeTruthy();
    expect(screen.getByTestId("ed-text-copy-style")).toBeTruthy();
    expect(screen.getByTestId("ed-text-lock")).toBeTruthy();
  });

  it("顶部样式栏修改字号与颜色会作用到画布文字", async () => {
    renderEditor();
    fireEvent.click(screen.getByTestId("ed-left-text"));
    fireEvent.click(screen.getByTestId("ed-text-material-hero-sale"));
    await waitFor(() => expect(screen.getByTestId("ed-text-toolbar")).toBeTruthy());
    fireEvent.change(screen.getByTestId("ed-text-size"), { target: { value: "72" } });
    fireEvent.change(screen.getByTestId("ed-text-color"), { target: { value: "#f53f3f" } });
    await waitFor(() => {
      const el = screen.getByTestId("ed-canvas-text");
      expect(el.style.fontSize).toBe("72px");
      expect(el.style.color).toBe("rgb(245, 63, 63)");
    });
  });
});

describe("App /editor 文字素材拖入与拖动", () => {
  it("文字素材可拖入空白画布成为图层，图层可拖动并保留位置", async () => {
    renderEditor();
    fireEvent.click(screen.getByTestId("ed-left-text"));
    const card = screen.getByTestId("ed-text-material-hero-sale");
    fireEvent.dragStart(card, { dataTransfer: { setData: vi.fn(), effectAllowed: "" } });
    const stage = document.querySelector(".canvas-stage") as HTMLElement;
    stage.getBoundingClientRect = () => ({ left: 100, top: 50, width: 800, height: 600,
      right: 900, bottom: 650, x: 100, y: 50, toJSON: () => ({}) }) as DOMRect;
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 250, clientY: 200 });
    Object.defineProperty(drop, "dataTransfer", { value: {
      getData: (mime: string) => mime === "application/x-rb-editor-text"
        ? JSON.stringify({ content: "爆款简洁纸品", name: "标题文案", style: { font_size: 76 } }) : "",
    } });
    stage.dispatchEvent(drop);
    await waitFor(() => expect(screen.getByTestId("ed-canvas-text")).toBeTruthy());
    const layer = screen.getByTestId("ed-canvas-text") as HTMLElement;
    expect(layer.style.left).toBe("150px");
    expect(layer.style.top).toBe("150px");
    for (const [type, x, y] of [["pointerdown", 150, 150], ["pointermove", 190, 180], ["pointerup", 190, 180]] as const) {
      const evt = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      Object.defineProperty(evt, "pointerId", { value: 1 });
      fireEvent(layer, evt);
    }
    expect(layer.style.left).toBe("190px");
    expect(layer.style.top).toBe("180px");
  });
});

describe("App 新工作台三栏布局（用户设计稿）", () => {
  it("左侧模板库可切换并套用 prompt 到工具控制台（不自动跳走）", async () => {
    login.mockResolvedValue({ access_token: "token-tpl", token_type: "bearer" });
    renderEditor();
    fireEvent.click(await screen.findByRole("tab", { name: "模板" }));
    fireEvent.click(screen.getByTestId("template-white"));
    // 点击模板后停留在模板面板（用户反馈「又跳转到工具了」），不自动切 tab。
    expect(screen.getByTestId("ed-left-templates").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("ed-panel-templates").hasAttribute("hidden")).toBe(false);
    // prompt 已写入工具表单，用户手动切到工具即可看到。
    fireEvent.click(screen.getByTestId("ed-left-tools"));
    await waitFor(() => expect(
      document.querySelector<HTMLElement>("[data-testid='tool-example']")?.textContent
    ).toContain("纯白"));
  });

  it("左侧工具 / 中间画布 / 右侧图层历史常驻，工具栏与空状态引导齐全", async () => {
    login.mockResolvedValue({ access_token: "token-layout", token_type: "bearer" });
    renderEditor();

    expect(document.querySelector(".tool-rail")).toBeTruthy();
    expect(document.querySelector(".workspace")).toBeTruthy();
    expect(document.querySelector(".inspector")).toBeTruthy();

    const topbar = document.querySelector(".app-topbar") as HTMLElement;
    expect(within(topbar).getByText("上传图片")).toBeTruthy();
    expect(within(topbar).getByText("批量替换商品")).toBeTruthy();
    expect(within(topbar).getByText("导出 PNG")).toBeTruthy();

    expect(screen.getByTestId("canvas-blank")).toBeTruthy();
    expect(screen.queryByText("先上传一张商品图，再选工具")).toBeNull();
    await waitFor(() => expect(screen.getByText(/演示模式/)).toBeTruthy());
  });

  it("点击模板后停留在模板面板，prompt 写入工具表单（切回工具可见）", async () => {
    login.mockResolvedValue({ access_token: "token-tabs", token_type: "bearer" });
    renderEditor();
    await screen.findByTestId("tool-example");

    fireEvent.click(screen.getByTestId("ed-left-templates"));
    fireEvent.click(await screen.findByTestId("template-white"));
    // 用户反馈「点击模板又跳转到工具了」：点击后必须仍停留在模板面板。
    expect(screen.getByTestId("ed-panel-templates").hasAttribute("hidden")).toBe(false);
    expect(screen.getByTestId("ed-panel-tools").hasAttribute("hidden")).toBe(true);
    // prompt 仍写入工具表单，用户手动切回工具即可看到。
    fireEvent.click(screen.getByTestId("ed-left-tools"));
    await waitFor(() => expect(screen.getByTestId("tool-example").textContent).toContain("纯白"));

    const rightTabs = screen.getByRole("tablist", { name: "右侧面板" });
    fireEvent.click(within(rightTabs).getByRole("tab", { name: "历史" }));
    await waitFor(() => expect(screen.getByText("暂无历史记录")).toBeTruthy());
    expect(document.getElementById("history-panel")?.hasAttribute("hidden")).toBe(false);
    expect(document.getElementById("layer-panel")?.hasAttribute("hidden")).toBe(true);

    fireEvent.click(screen.getByTestId("ed-left-assets"));
    expect(screen.getByTestId("ed-panel-assets").hasAttribute("hidden")).toBe(false);
  });

});

describe("图层稿模式（与整图并存）", () => {
  const TPL = {
    id: "t1", name: "测试模板", owner: "sys", cover: null, category: null,
    pages: [{ id: "p1", name: "页1", width: 800, height: 800, background: "#fff", layers: [
      { id: "l1", type: "text", name: "文案1", src: null, content: "店铺活动", x: 0, y: 0,
        width: 100, height: 30, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" },
    ] }],
  };

  it("@layers 模板套用后进入图层稿模式，图层行具备显隐/上移/下移/删除", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    expect(screen.getByTestId("ed-mode-layers").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("ed-true-layer-l1")).toBeTruthy();
    expect(screen.getByTestId("ed-true-vis-l1")).toBeTruthy();
    expect(screen.getByTestId("ed-true-up-l1")).toBeTruthy();
    expect(screen.getByTestId("ed-true-down-l1")).toBeTruthy();
    expect(screen.getByTestId("ed-true-del-l1")).toBeTruthy();
    // 整图能力仍在：翻转等按钮不能因进入图层稿而消失。
    expect([...document.querySelectorAll(".canvas-actions button")].map((b) => b.textContent))
      .toContain("水平翻转");
  });

  it("@layers 文字层缩略图显示文字内容，图片层缩略图显示图片", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      image_id: "img-1", revision: 1, history_seq: 0,
      pages: [{ id: "p1", name: "页1", width: 800, height: 800, background: "#fff", layers: [
        ...TPL.pages[0].layers,
        { id: "li1", type: "image", name: "图片", src: "bg-asset:img1", content: null,
          x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 1, blend: "normal" },
      ] }],
    });
    (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:layer-thumb");
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-layer-l1")).toBeTruthy());
    // 文字层：黄色 T 图标 + 名称显示实际文字内容（不是通用名"文案1"），不是空白格。
    const textThumb = screen.getByTestId("ed-true-layer-thumb-l1");
    expect(textThumb.classList.contains("ed-true-layer-thumb-text")).toBe(true);
    expect(screen.getByTestId("ed-true-layer-l1").textContent).toContain("店铺活动");
    // 图片层：缩略图是真实图片 src。
    await waitFor(() => expect(
      (screen.getByTestId("ed-true-layer-thumb-li1") as HTMLImageElement).getAttribute("src")
    ).toBe("blob:layer-thumb"));
  });

  it("@page 深链模板加载完成后，从页面右键打开预览自动补上合成图", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    // 模板深链异步套用；加载完成后从页面右键打开预览，必须拿到当前页合成图。
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    openPagePreview();
    await waitFor(() => expect(api.previewLayerDocument).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("composition-preview-image")).toBeTruthy());
    expect(screen.queryByTestId("composition-preview-loading")).toBeNull();
  });

  it("@page 整图改为预览弹窗：始终显示当前页，不被历史结果图覆盖，主画布仍是图层稿", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:history-result");
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    openPagePreview();
    await waitFor(() => expect(screen.getByTestId("composition-preview-image").getAttribute("src")).toBe("blob:preview"));
    // 主画布不被预览占据：图层稿仍在，整图模式未启用。
    expect(screen.getByTestId("ed-true-canvas")).toBeTruthy();
    expect(screen.queryByTestId("canvas-after")).toBeNull();

    fireEvent.click(screen.getByTestId("composition-preview-close"));
    fireEvent.click(screen.getByTestId("result-r1"));
    openPagePreview();
    await waitFor(() => expect(screen.getByTestId("composition-preview-image").getAttribute("src")).toBe("blob:preview"));
  });

  it("@page 整图预览弹窗不叠加历史结果层，只显示当前页水壶", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    (api.fetchResultUrl as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("blob:history-result");
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    openPagePreview();
    // 预览弹窗是纯合成图，只读展示当前页，不存在 Konva 历史层叠加。
    await waitFor(() => expect(screen.getByTestId("composition-preview-image").getAttribute("src")).toBe("blob:preview"));
    expect(document.querySelector('[data-testid="konva-stage-host"]')).toBeNull();
    expect(screen.queryByText(/history-result/)).toBeNull();
  });

  it("@page 当前页预览弹窗展示合成原图，不继承残留 transform", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    // 用户此前手动旋转/放大过上传图，retouch.transform 残留了非单位变换。
    localStorage.setItem("retouch.transform", JSON.stringify({ x: 0, y: 0, scale: 1.3, rotation: -12 }));
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    openPagePreview();
    // 弹窗直接展示后端合成的原图 blob，不经 DOM 变换控件，故不会倾斜/裁切。
    await waitFor(() => expect(screen.getByTestId("composition-preview-image").getAttribute("src")).toBe("blob:preview"));
    expect(document.querySelector(".canvas-transform")).toBeNull();
  });

  it("@layers 整图预览弹窗显示当前图层页的合成图，不再空白", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    (api.previewLayerDocument as unknown as ReturnType<typeof vi.fn>).mockClear();

    openPagePreview();
    await waitFor(() => expect(api.previewLayerDocument).toHaveBeenCalledWith("img-1", "p1"));
    await waitFor(() => expect(screen.getByTestId("composition-preview-image")).toBeTruthy());
    expect(screen.queryByTestId("composition-preview-loading")).toBeNull();

    // 关闭再打开不重复合成（缓存命中）；主画布始终是图层稿。
    fireEvent.click(screen.getByTestId("composition-preview-close"));
    openPagePreview();
    await waitFor(() => expect(api.previewLayerDocument).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("ed-true-canvas")).toBeTruthy();
  });

  it("@page 预览弹窗导出走同一端点同参数，保证预览与成品一比一", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    openPagePreview();
    await waitFor(() => expect(screen.getByTestId("composition-preview-image")).toBeTruthy());
    (api.exportLayerPreviewBlob as unknown as ReturnType<typeof vi.fn>).mockClear();

    fireEvent.click(screen.getByTestId("composition-preview-export"));
    await waitFor(() => expect(api.exportLayerPreviewBlob).toHaveBeenCalledWith("img-1", "p1"));
    await waitFor(() => expect(screen.getByText(/已导出当前页 PNG/)).toBeTruthy());
  });

  it("@layers 画布快速工具作用于选中图层，无需先上传整图", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-canvas")).toBeTruthy());
    const btn = (name: string) => document.querySelector(`.canvas-actions button[aria-label="${name}"]`) as HTMLButtonElement;
    // 没选图层时禁用，避免误作用于不存在的整图。
    expect(btn("水平翻转").disabled).toBe(true);
    expect(screen.getByText("图层稿 · 1 层")).toBeTruthy();

    fireEvent.click(screen.getByTestId("ed-true-layer-l1"));
    await waitFor(() => expect(btn("水平翻转").disabled).toBe(false));
    expect(screen.getByText("已选 文字1")).toBeTruthy();

    const latest = () => {
      const call = (api.updateLayerDocument as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
      const pages = call?.[1] as { layers: Record<string, unknown>[] }[] | undefined;
      return pages?.[0]?.layers.find((l: Record<string, unknown>) => l.id === "l1")!;
    };
    fireEvent.click(btn("水平翻转"));
    await waitFor(() => expect(latest().flip_h).toBe(true));
    fireEvent.click(btn("垂直翻转"));
    await waitFor(() => expect(latest().flip_v).toBe(true));
    fireEvent.click(btn("旋转 90 度"));
    await waitFor(() => expect(latest().rotation).toBe(90));
    fireEvent.click(btn("裁剪"));
    await waitFor(() => expect(latest().height).toBe(24));
    fireEvent.click(btn("放大两倍"));
    await waitFor(() => expect(latest().width).toBe(200));
    // 整图工具没被误触发：这些操作全部落在图层文档上。
    expect(api.runTool).not.toHaveBeenCalled();
  });

  it("@templates 左侧模板面板可选真模板套用为图层稿（对齐 /design）", async () => {
    login.mockResolvedValue({ access_token: "token-real-tpl", token_type: "bearer" });
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor");
    renderEditor();
    fireEvent.click(await screen.findByTestId("ed-left-templates"));
    // 真模板库出现（来自 listTemplates），点击整页套用为可编辑图层稿。
    const card = await screen.findByTestId("ed-real-tpl-t1");
    expect(card.textContent).toContain("测试模板");
    fireEvent.click(card);
    fireEvent.click(screen.getByTestId("tpl-apply-replace"));
    await waitFor(() => expect(api.applyTemplate).toHaveBeenCalledWith(
      "t1", "img-1", "p1", expect.any(Number), "replace_all"));
    await waitFor(() => expect(screen.getByTestId("ed-mode-layers").getAttribute("aria-selected")).toBe("true"));
    // 套用后仍停留模板面板（不跳工具），且选中态落在套用的模板上。
    expect(screen.getByTestId("ed-panel-templates").hasAttribute("hidden")).toBe(false);
    expect(card.className).toContain("active");
  });

  it("@layers 每个图层都有更多操作按钮，点击弹出完整右键菜单", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-menu-l1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("ed-true-menu-l1"));
    await waitFor(() => expect(screen.getByTestId("layer-context-menu")).toBeTruthy());
    for (const id of ["select", "save", "mask", "copy", "cut", "paste", "copystyle",
      "props", "order", "align", "opacity", "lock", "color", "delete"]) {
      expect(screen.getByTestId(`layer-menu-${id}`)).toBeTruthy();
    }
  });

  it("@layers 图层行显示缩略图：图片用语义名、文字用文案内容，可按属性过滤商品", async () => {
    const roleTpl = {
      ...TPL,
      pages: [{ ...TPL.pages[0], layers: [
        { id: "goods", type: "image", name: "商品位", src: "asset-goods", role: "商品",
          content: null, x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 3, blend: "normal" },
        { id: "copy", type: "text", name: "文案1", src: null, role: "文字",
          content: "活动", x: 0, y: 0, width: 100, height: 30, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 2, blend: "normal" },
        { id: "remote", type: "image", name: "蒙版1", src: "https://img14.360buyimg.com/x.jpg", role: "图片",
          content: null, x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 1, blend: "normal" },
        { id: "bg", type: "image", name: "模板画面", src: "/cover.jpg",
          content: null, x: 0, y: 0, width: 800, height: 800, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 0, blend: "normal" },
      ] }],
    };
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [roleTpl] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      image_id: "img-1", revision: 1, history_seq: 0, pages: roleTpl.pages,
    });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-layer-thumb-goods")).toBeTruthy());
    expect(screen.getByTestId("ed-true-layer-goods").textContent).toBe("商品1");
    expect(screen.getByTestId("ed-true-layer-copy").textContent).toBe("活动");
    await waitFor(() => expect(screen.getByTestId("ed-true-layer-thumb-goods").getAttribute("src")).toBe("blob:asset"));
    // 模板真实图层是公开 CDN 图片，不鉴权直接作缩略图，不能走素材接口（会 404）。
    expect(screen.getByTestId("ed-true-layer-thumb-remote").getAttribute("src"))
      .toBe("https://img14.360buyimg.com/x.jpg");
    const filter = screen.getByTestId("ed-layer-role-filter") as HTMLSelectElement;
    fireEvent.change(filter, { target: { value: "商品" } });
    expect(screen.getByTestId("ed-true-layer-goods")).toBeTruthy();
    expect(screen.queryByTestId("ed-true-layer-copy")).toBeNull();
    fireEvent.change(filter, { target: { value: "全部" } });
    expect(screen.getByTestId("ed-true-layer-copy")).toBeTruthy();
  });

  it("@layers 属性子菜单修改图层属性后写回 role 与语义名", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-menu-l1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("ed-true-menu-l1"));
    fireEvent.click(await screen.findByTestId("layer-menu-props"));
    fireEvent.click(await screen.findByTestId("layer-menu-role-LOGO"));
    await waitFor(() => {
      const call = (api.updateLayerDocument as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
      const layer = (call?.[1][0].layers as { id: string; role: string; name: string }[]).find((l) => l.id === "l1");
      expect(layer?.role).toBe("LOGO");
      expect(layer?.name).toBe("LOGO1");
    });
  });

  it("@layers 商品图层可直接替换为新上传素材", async () => {
    (api.uploadBgAsset as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      asset_id: "asset-replaced", url: "/api/assets/background/asset-replaced", width: 100, height: 100,
    });
    const productTpl = {
      ...TPL,
      pages: [{ ...TPL.pages[0], layers: [
        { ...TPL.pages[0].layers[0], id: "goods", type: "image", name: "商品位", role: "商品",
          src: null, z: 1 },
      ] }],
    };
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [productTpl] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      image_id: "img-1", revision: 1, history_seq: 0, pages: productTpl.pages,
    });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-layer-replace-goods")).toBeTruthy());
    fireEvent.click(screen.getByTestId("ed-layer-replace-goods"));
    fireEvent.change(screen.getByTestId("ed-layer-replace-input"), {
      target: { files: [new File(["x"], "new.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(api.uploadBgAsset).toHaveBeenCalled());
    await waitFor(() => {
      const call = (api.updateLayerDocument as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
      const layer = (call?.[1][0].layers as { id: string; src: string }[]).find((l) => l.id === "goods");
      expect(layer?.src).toBe("asset-replaced");
    });
  });

  it("@layers 点显隐写回文档；整图预览弹窗不占据/隐藏图层稿画布", async () => {
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [TPL] });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-vis-l1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("ed-true-vis-l1"));
    await waitFor(() => expect(api.updateLayerDocument).toHaveBeenCalled());
    openPagePreview();
    // 预览弹窗只读展示，主画布图层稿始终可见、可继续编辑。
    await waitFor(() => expect(screen.getByTestId("composition-preview-dialog")).toBeTruthy());
    expect(document.querySelector('[data-testid="ed-true-canvas"]')).toBeTruthy();
    expect(screen.getByTestId("ed-mode-layers").getAttribute("aria-selected")).toBe("true");
  });

  it("@layers 成图就是成图图层就是图层：套用时隐藏烘焙成品图、保留可编辑散层可见", async () => {
    // 导入脚本已修正组坐标与文字坐标，散层能正确拼出原稿；成品图是烘焙好的
    // 不可编辑成图（文字已画进像素），必须隐藏，否则与散层文字画两遍。
    const mixedTpl = {
      ...TPL,
      pages: [{ ...TPL.pages[0], layers: [
        { id: "master", type: "image", name: "模板画面", src: "/tpl-cover.jpg", content: null,
          x: 0, y: 0, width: 800, height: 800, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 0, blend: "normal" },
        ...TPL.pages[0].layers,
        { id: "mask-jpg", type: "image", name: "蒙版7", src: "https://cdn/x.jpg", content: null,
          x: 276, y: 709, width: 524, height: 91, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 11, blend: "normal" },
      ] }],
    };
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [mixedTpl] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      image_id: "img-1", revision: 1, history_seq: 0, pages: mixedTpl.pages,
    });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-vis-master")).toBeTruthy());
    expect(screen.getByTestId("ed-true-vis-master").textContent).toBe("隐");
    expect(screen.getByTestId("ed-true-vis-mask-jpg").textContent).toBe("显");
    await waitFor(() => {
      const lastCall = (api.updateLayerDocument as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
      const layers = lastCall?.[1][0].layers as { id: string; visible: boolean }[];
      expect(layers.find((l) => l.id === "master")?.visible).toBe(false);
      expect(layers.find((l) => l.id === "mask-jpg")?.visible).toBe(true);
    });
  });

  it("@layers 只有隐藏占位层时保留成品图可见（避免画布全白）", async () => {
    // 回归：ling-1584734599129378817 只有成品图 + 两个默认隐藏的占位层，
    // 旧规则按「存在非成品图层」隐藏成品图，导致所有层都隐藏、画布全白。
    const placeholderTpl = {
      ...TPL,
      pages: [{ ...TPL.pages[0], layers: [
        { id: "master", type: "image", name: "模板画面", src: "/cover.jpg", content: null,
          x: 0, y: 0, width: 800, height: 800, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 0, blend: "normal" },
        { id: "ph-text", type: "text", name: "文案位", src: null, content: "",
          x: 80, y: 624, width: 640, height: 64, rotation: 0, opacity: 1,
          visible: false, locked: false, z: 1, blend: "normal" },
        { id: "ph-img", type: "image", name: "商品位", src: null, content: null,
          x: 240, y: 240, width: 320, height: 320, rotation: 0, opacity: 1,
          visible: false, locked: false, z: 2, blend: "normal" },
      ] }],
    };
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [placeholderTpl] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      image_id: "img-1", revision: 1, history_seq: 0, pages: placeholderTpl.pages,
    });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-vis-master")).toBeTruthy());
    expect(screen.getByTestId("ed-true-vis-master").textContent).toBe("显");
    expect(screen.getByTestId("ed-true-vis-ph-text").textContent).toBe("隐");
  });
});

describe("批量导入商品", () => {
  it("顶部入口打开向导，按选择顺序把多张图写回商品图层", async () => {
    const goodsTpl = {
      id: "t1", name: "测试模板", owner: "sys", cover: null, category: null,
      pages: [{ id: "p1", name: "页1", width: 800, height: 800, background: "#fff", layers: [
        { id: "g1", type: "image", name: "商品1", src: "old1", content: null,
          x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 2, blend: "normal", role: "商品" },
        { id: "g2", type: "image", name: "商品2", src: "old2", content: null,
          x: 120, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
          visible: true, locked: false, z: 1, blend: "normal", role: "商品" },
      ] }],
    };
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [goodsTpl] });
    (api.applyTemplate as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      image_id: "img-1", revision: 1, history_seq: 0, pages: goodsTpl.pages,
    });
    (api.listUserAssets as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ items: [
      { id: "ua-green", name: "green.png", category: "", source: "upload",
        ref_asset_id: "asset-green", created_at: 1 },
    ] });
    (api.uploadBgAsset as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      asset_id: "asset-red", url: "/api/assets/background/asset-red", width: 100, height: 100,
    });
    window.history.pushState({}, "", "/editor?template=t1");
    renderEditor();
    await waitFor(() => expect(screen.getByTestId("ed-true-layer-g1")).toBeTruthy());

    fireEvent.click(screen.getByTestId("batch-replace-products"));
    expect(screen.getByTestId("brp-dialog")).toBeTruthy();
    expect(screen.getByTestId("brp-layer-g1").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("brp-next"));
    fireEvent.click(screen.getByTestId("brp-asset-ua-green"));
    fireEvent.change(screen.getByTestId("brp-upload-input"), {
      target: { files: [new File(["x"], "red.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(screen.getByTestId("brp-selected").textContent).toContain("已选中 2/2"));
    fireEvent.click(screen.getByTestId("brp-finish"));
    await waitFor(() => {
      const call = (api.updateLayerDocument as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
      const layers = (call?.[1][0].layers as { id: string; src: string }[]);
      expect(layers.find((l) => l.id === "g1")?.src).toBe("asset-green");
      expect(layers.find((l) => l.id === "g2")?.src).toBe("asset-red");
    });
    expect(screen.queryByTestId("brp-dialog")).toBeNull();
  });
});
