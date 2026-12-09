import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import ToolConsole from "./ToolConsole";
import type { Tool } from "../types";

// 白屏回归：首屏渲染不得因 current 提前引用（TDZ）抛错导致整棵树挂载失败。
const ERASE: Tool = {
  name: "erase",
  label: "擦除",
  description: "擦除区域",
  category: "region",
  queued: true,
  params: [],
};

const GENERATE: Tool = {
  name: "text_to_image",
  label: "文生图 / 营销图",
  description: "按文本描述生成商品主图，无需源图。",
  category: "generate",
  queued: true,
  params: [
    { name: "prompt", type: "str", required: false, default: null, description: "生成描述", options: [] },
  ],
};

const FLIP: Tool = {
  name: "flip_horizontal", label: "水平翻转", description: "本地像素变换",
  category: "retouch", queued: false, params: [],
};

const BACKGROUND: Tool = {
  name: "background_replace",
  label: "换背景",
  description: "保留商品原像素，只重绘背景区域。",
  category: "region",
  queued: true,
  params: [
    { name: "prompt", type: "str", required: false, default: null, description: "新背景描述", options: [] },
    { name: "lighting", type: "float", required: false, default: 1.0, description: "光照", options: [] },
    { name: "grain", type: "float", required: false, default: 0.6, description: "颗粒", options: [] },
    { name: "blend", type: "float", required: false, default: 1.0, description: "回混", options: [] },
    { name: "seed", type: "int", required: false, default: null, description: "种子", options: [] },
    { name: "bg_asset_id", type: "str", required: false, default: null, description: "背景素材", options: [] },
  ],
};

vi.mock("../api/client", () => ({
  listTools: vi.fn(),
  listBgAssets: vi.fn(),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  fetchAssetUrl: vi.fn(),
  runTool: vi.fn(),
  streamBackgroundReplace: vi.fn(),
  resultUrl: vi.fn(() => ""),
}));

import * as api from "../api/client";

const listTools = api.listTools as unknown as ReturnType<typeof vi.fn>;
const listBgAssets = api.listBgAssets as unknown as ReturnType<typeof vi.fn>;
const fetchAssetUrl = api.fetchAssetUrl as unknown as ReturnType<typeof vi.fn>;
const runTool = api.runTool as unknown as ReturnType<typeof vi.fn>;
const streamBackgroundReplace = api.streamBackgroundReplace as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listTools.mockResolvedValue([ERASE]);
  listBgAssets.mockResolvedValue([]);
  fetchAssetUrl.mockResolvedValue("blob:asset");
  runTool.mockResolvedValue({ result_id: "r1", tool: "erase", meta: {} });
  streamBackgroundReplace.mockResolvedValue("r-sse");
});

it("@e2 左侧工具栈不显示非 AI 工具，URL 直达也不渲染其表单", async () => {
  listTools.mockResolvedValue([FLIP, BACKGROUND]);
  render(<ToolConsole imageId="img-1" imageUrl="blob:x" onResult={() => {}} initialTool="flip_horizontal" />);
  await waitFor(() => expect(screen.queryByText("水平翻转")).toBeNull());
  expect(screen.queryByText("本地像素变换")).toBeNull();
});

describe("ToolConsole 首屏渲染（白屏回归）", () => {
  it("首屏渲染不抛错，能显示后端返回的工具", async () => {
    render(<ToolConsole imageId={null} imageUrl={null} onResult={() => {}} />);
    expect(await screen.findByText(ERASE.label)).toBeTruthy();
  });
});

describe("ToolConsole 文生图无图运行（@f1）", () => {
  it("category=generate 未上传图片仍可执行，显示「无需源图」且 imageId 传 null", async () => {
    listTools.mockResolvedValue([GENERATE]);
    render(<ToolConsole imageId={null} imageUrl={null} onResult={() => {}} />);

    fireEvent.click(await screen.findByText(GENERATE.label));
    expect(await screen.findByText("无需源图：仅凭描述生成商品图")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/生成描述/), { target: { value: "白色背景运动鞋主图" } });
    const runButton = screen.getByText("执行") as HTMLButtonElement;
    expect(runButton.disabled).toBe(false);
    fireEvent.click(runButton);

    await waitFor(() =>
      expect(runTool).toHaveBeenCalledWith(
        "text_to_image",
        null,
        expect.objectContaining({ prompt: "白色背景运动鞋主图" })
      )
    );
    expect(screen.queryByText(/请先上传图片/)).toBeNull();
  });

  it("非 generate 工具未上传图片仍禁止执行", async () => {
    render(<ToolConsole imageId={null} imageUrl={null} onResult={() => {}} />);
    fireEvent.click(await screen.findByText(ERASE.label));
    const runButton = await screen.findByText("执行") as HTMLButtonElement;
    expect(runButton.disabled).toBe(true);
    fireEvent.click(runButton);
    // 按钮禁用是正确守卫，界面给出「需先上传图片」提示，不会发请求。
    expect(screen.getByText("需先上传图片")).toBeTruthy();
    expect(runTool).not.toHaveBeenCalled();
  });
});

describe("ToolConsole 素材元信息（@f3）", () => {
  it("显示 filename；filename 为空时回退 asset_id", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    listBgAssets.mockResolvedValue([
      { asset_id: "asset-1", url: "/u1", width: 800, height: 600, filename: "summer-bg.png", content_type: "image/png" },
      { asset_id: "asset-2", url: "/u2", width: 800, height: 600, filename: null, content_type: null },
    ]);
    render(<ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} />);

    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));
    const names = () => Array.from(document.querySelectorAll(".tc-asset-name")).map((el) => el.textContent || "");
    await waitFor(() => expect(names().some((n) => n.includes("summer-bg.png"))).toBe(true));
    expect(screen.getByText("image/png")).toBeTruthy();
    expect(names().some((n) => n.includes("asset-2"))).toBe(true);
  });
});

describe("ToolConsole 素材删除回归（E2E）", () => {
  it("删除当前选中素材后清空 bg_asset_id，避免后续执行 404", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    listBgAssets.mockResolvedValue([
      { asset_id: "asset-1", url: "/u1", width: 800, height: 600, filename: "a.png", content_type: "image/png" },
    ]);
    (api.deleteBgAsset as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true });
    listBgAssets.mockResolvedValueOnce([
      { asset_id: "asset-1", url: "/u1", width: 800, height: 600, filename: "a.png", content_type: "image/png" },
    ]).mockResolvedValue([]);
    render(<ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));
    await waitFor(() => expect(document.querySelector(".tc-asset-name")?.textContent).toContain("a.png"));
    fireEvent.click(document.querySelector(".tc-asset") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".tc-asset-preview")).toBeTruthy());
    fireEvent.click(document.querySelector(".tc-asset-del") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".tc-asset-preview")).toBeNull());
    fireEvent.change(screen.getByLabelText(/新背景描述/), { target: { value: "白底" } });
    // 非默认融合参数强制走标准 POST 路径，才能断言 payload 里没有已删除素材 id
    fireEvent.change(screen.getByLabelText(/光照/), { target: { value: "0.8" } });
    fireEvent.click(screen.getByText("执行"));
    await waitFor(() => expect(runTool).toHaveBeenCalledWith(
      "background_replace", "img-1", expect.not.objectContaining({ bg_asset_id: expect.anything() })
    ));
  });
});

describe("ToolConsole 素材缩略图鉴权（E2E）", () => {
  it("缩略图走带 JWT 的 blob URL，不再直接请求无 Authorization 的素材端点", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    listBgAssets.mockResolvedValue([
      { asset_id: "asset-1", url: "/api/assets/background/asset-1", width: 800, height: 600, filename: "a.png", content_type: "image/png" },
    ]);
    fetchAssetUrl.mockResolvedValue("blob:secure-asset");

    render(<ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));

    await waitFor(() => expect(fetchAssetUrl).toHaveBeenCalledWith("asset-1"));
    const img = await waitFor(() => {
      const el = document.querySelector(".tc-asset img") as HTMLImageElement | null;
      expect(el?.getAttribute("src")).toBe("blob:secure-asset");
      return el as HTMLImageElement;
    });
    expect(img.getAttribute("src")).not.toContain("/api/assets/background/");
  });
});

describe("ToolConsole 进度反馈（@f4）", () => {
  it("background_replace 可 SSE 表达时消费流并更新步骤文本", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    streamBackgroundReplace.mockImplementation(async (_id, _prompt, _provider, onEvent) => {
      onEvent({ step: "select", msg: "选区：自动/笔刷生成 mask" });
      await gate;
      onEvent({ step: "done", result_id: "r-sse" });
      return "r-sse";
    });
    const onResult = vi.fn();
    render(<ToolConsole imageId="img-1" imageUrl="/src" onResult={onResult} />);

    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));
    fireEvent.change(screen.getByLabelText(/新背景描述/), { target: { value: "柔和影棚背景" } });
    fireEvent.click(screen.getByText("执行"));

    expect(await screen.findByText(/选区：自动\/笔刷生成 mask/)).toBeTruthy();
    await act(async () => {
      release();
    });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith("r-sse"));
    expect(runTool).not.toHaveBeenCalled();
  });
});

describe("ToolConsole 设计稿联动", () => {
  it("@s2 指定 initialTool 时预选对应工具", async () => {
    listTools.mockResolvedValue([BACKGROUND, GENERATE]);
    render(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}}
                   initialTool="text_to_image"
                   examplePrompt={{ text: "红底商品图", seq: 1 }} />
    );
    await waitFor(() => expect((screen.getByLabelText(/生成描述/) as HTMLTextAreaElement).value)
      .toBe("红底商品图"));
  });

  it("示例提示词变化时自动选中换背景并填入描述", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    render(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}}
                   examplePrompt={{ text: "把背景换成纯白影棚", seq: 1 }} />
    );
    await waitFor(() => expect((screen.getByLabelText(/新背景描述/) as HTMLInputElement).value)
      .toBe("把背景换成纯白影棚"));
  });

  it("选中素材后显示大图预览与文件名，不再只显示一串 ID", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    listBgAssets.mockResolvedValue([
      { asset_id: "asset-1", url: "/u1", width: 800, height: 600, filename: "studio-bg.png", content_type: "image/png" },
    ]);
    fetchAssetUrl.mockResolvedValue("blob:preview");
    render(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} selectedAssetId="asset-1" />
    );
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));

    const preview = await waitFor(() => {
      const el = document.querySelector(".tc-asset-preview");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(preview.querySelector("img")?.getAttribute("src")).toBe("blob:preview");
    expect(preview.textContent).toContain("studio-bg.png");
    expect(preview.textContent).toContain("800×600");
    expect(screen.queryByText(/asset-1/)).toBeNull();
  });

  it("素材版本变化后重新拉取列表，左侧下拉出现新上传的素材", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    listBgAssets
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { asset_id: "asset-new", url: "/u", width: 640, height: 480, filename: "new-blue-bg.png", content_type: "image/png" },
      ]);
    const { rerender } = render(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} assetsVersion={0} />
    );
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));
    await waitFor(() => expect(listBgAssets).toHaveBeenCalledTimes(1));

    rerender(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} assetsVersion={1} />
    );
    await waitFor(() => expect(listBgAssets).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(
      [...document.querySelectorAll(".tc-asset-select option")].some((o) => o.textContent === "new-blue-bg.png")
    ).toBe(true));
  });

  it("素材库选中的 id 写入执行参数", async () => {
    listTools.mockResolvedValue([BACKGROUND]);
    render(
      <ToolConsole imageId="img-1" imageUrl="/src" onResult={() => {}} selectedAssetId="asset-9" />
    );
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(BACKGROUND.label) }));
    fireEvent.change(screen.getByLabelText(/光照/), { target: { value: "0.8" } });
    fireEvent.click(screen.getByText("执行"));
    await waitFor(() => expect(runTool).toHaveBeenCalledWith(
      "background_replace", "img-1", expect.objectContaining({ bg_asset_id: "asset-9" })
    ));
  });
});
