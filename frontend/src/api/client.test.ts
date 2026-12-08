import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  clearProviderConfig, clearToken, fetchAssetUrl, fetchHealth, fetchLayerDoc, fetchMyPlan,
  fetchUsage, layerUndo, layerUpdate, listTools, putLayerDoc, runTool, setProviderConfig,
  setToken, snapshotLayers, streamBackgroundReplace,
} from "./client";

const originalFetch = globalThis.fetch;
const originalCreateObjectURL = URL.createObjectURL;

beforeEach(() => {
  vi.clearAllMocks();
  setToken("test-token");
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  URL.createObjectURL = originalCreateObjectURL;
  localStorage.clear();
  sessionStorage.clear();
  clearProviderConfig();
});

describe("套餐状态（billing）", () => {
  it("fetchMyPlan 走 /billing/status（旧 token 可读）", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ plan: "pro", version: 1 }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const plan = await fetchMyPlan();
    expect(plan).toEqual({ plan: "pro", version: 1 });
    expect(String(fetchMock.mock.calls[0][0])).toContain("/billing/status");
  });
});

describe("BYOK 请求头（不落 localStorage）", () => {
  it("@s4 保存的 Key 出现在请求头且不进入 URL/body", async () => {
    setProviderConfig("dashscope", "sk-header-secret");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result_id: "r-1" }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await runTool("background_replace", "img-1", { prompt: "白底" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Provider-Name"]).toBe("dashscope");
    expect(headers["X-Provider-Key"]).toBe("sk-header-secret");
    expect(url).not.toContain("sk-header-secret");
    expect(String(init.body)).not.toContain("sk-header-secret");
    expect(localStorage.getItem("rb_provider_key")).toBeNull();
  });

  it("@s4 清除后请求头不再携带 Key", async () => {
    setProviderConfig("dashscope", "sk-header-secret");
    clearProviderConfig();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result_id: "r-1" }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await runTool("background_replace", "img-1", { prompt: "白底" });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Provider-Key"]).toBeUndefined();
  });

  it("@s4 非模型端点（工具清单/额度）不携带 Key", async () => {
    setProviderConfig("dashscope", "sk-header-secret");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ tools: [], remaining: 10 }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listTools();
    await fetchUsage();
    for (const [, init] of fetchMock.mock.calls as Array<[string, RequestInit]>) {
      const headers = init.headers as Record<string, string>;
      expect(headers["X-Provider-Key"]).toBeUndefined();
      expect(headers["X-Provider-Name"]).toBeUndefined();
    }
  });
});

describe("健康检查（可用性提示）", () => {
  it("fetchHealth 走 /api/health，兼容 Vite/Nginx 代理", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "ok", provider: "mock" }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const h = await fetchHealth();
    expect(h.provider).toBe("mock");
    expect(fetchMock.mock.calls[0][0]).toContain("/api/health");
  });
});

describe("失效 token 清理（真机 401 回归）", () => {
  it("clearToken 同时清掉 localStorage 与后续请求头", async () => {
    expect(localStorage.getItem("token")).toBe("test-token");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ plan: "free", version: 0 }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    clearToken();
    expect(localStorage.getItem("token")).toBeNull();

    await fetchMyPlan();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe("素材缩略图鉴权（E2E 401 回归）", () => {
  it("fetchAssetUrl 带 JWT 并把响应转成 blob URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["asset"]),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    URL.createObjectURL = vi.fn(() => "blob:asset") as unknown as typeof URL.createObjectURL;

    const url = await fetchAssetUrl("a-1");
    expect(url).toBe("blob:asset");
    const [u, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(u).toContain("/api/assets/background/a-1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
  });
});

describe("服务端图层文档（08）", () => {
  it("fetchLayerDoc / putLayerDoc / snapshot / undo 走正确端点", async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: string) => {
      calls.push(String(url));
      return {
        ok: true,
        json: async () => ({ image_id: "img-1", revision: 1, history_seq: 0, layers: [] }),
      } as Response;
    }) as unknown as typeof fetch;
    await fetchLayerDoc("img-1");
    await putLayerDoc("img-1", 0, []);
    await snapshotLayers("img-1", "res-1");
    await layerUndo("img-1");
    expect(calls.some((u) => u.includes("/layers/doc?image_id=img-1"))).toBe(true);
    expect(calls.some((u) => u.includes("/layers/snapshot"))).toBe(true);
    expect(calls.some((u) => u.includes("/layers/undo"))).toBe(true);
    expect(layerUpdate("img-1", 1, [])).toBeInstanceOf(Promise);
  });
});

describe("SSE 客户端解析（@f4）", () => {
  it("携带 Authorization 并解析 data: 事件，done 返回 result_id", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'data: {"step":"select","msg":"选区"}\n\n',
      'data: {"step":"fill","msg":"填充"}\n\ndata: {"step":"fuse","msg":"融合"}\n\ndata: {"step":"done","result_id":"res-1"}\n\n',
    ];
    let i = 0;
    const reader = {
      read: vi.fn(async () =>
        i < chunks.length
          ? { done: false, value: encoder.encode(chunks[i++]) }
          : { done: true, value: undefined }
      ),
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const seen: Array<{ step: string; msg?: string; result_id?: string }> = [];
    const resultId = await streamBackgroundReplace("img-1", "影棚背景", "", (e) => seen.push(e));

    expect(resultId).toBe("res-1");
    expect(seen.map((e) => e.step)).toEqual(["select", "fill", "fuse", "done"]);
    expect(seen[0].msg).toBe("选区");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/edit/background-replace/stream");
    expect(url).toContain("image_id=img-1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
  });

  it("HTTP 失败时显式抛错，不伪装成功", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "unauthorized" }) as any;
    await expect(streamBackgroundReplace("img-1", "x", "", () => {})).rejects.toThrow(/401/);
  });

  it("SSE 换背景携带 BYOK Key 请求头（不进 URL）", async () => {
    setProviderConfig("dashscope", "sk-sse-secret");
    const encoder = new TextEncoder();
    const reader = {
      read: vi.fn()
        .mockResolvedValueOnce({ done: false, value: encoder.encode('data: {"step":"done","result_id":"res-9"}\n\n') })
        .mockResolvedValueOnce({ done: true, value: undefined }),
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => reader } });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const resultId = await streamBackgroundReplace("img-1", "白底", "dashscope", () => {});

    expect(resultId).toBe("res-9");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Provider-Name"]).toBe("dashscope");
    expect(headers["X-Provider-Key"]).toBe("sk-sse-secret");
    expect(String(url)).not.toContain("sk-sse-secret");
  });
});
