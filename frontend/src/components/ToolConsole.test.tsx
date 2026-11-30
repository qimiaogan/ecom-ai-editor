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
  ],
};

vi.mock("../api/client", () => ({
  listTools: vi.fn(),
  listBgAssets: vi.fn(),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  runTool: vi.fn(),
  streamBackgroundReplace: vi.fn(),
  resultUrl: vi.fn(() => ""),
}));

import * as api from "../api/client";

const listTools = api.listTools as unknown as ReturnType<typeof vi.fn>;
const listBgAssets = api.listBgAssets as unknown as ReturnType<typeof vi.fn>;
const runTool = api.runTool as unknown as ReturnType<typeof vi.fn>;
const streamBackgroundReplace = api.streamBackgroundReplace as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listTools.mockResolvedValue([ERASE]);
  listBgAssets.mockResolvedValue([]);
  runTool.mockResolvedValue({ result_id: "r1", tool: "erase", meta: {} });
  streamBackgroundReplace.mockResolvedValue("r-sse");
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

    fireEvent.click(await screen.findByText(BACKGROUND.label));
    expect(await screen.findByText(/summer-bg\.png/)).toBeTruthy();
    expect(screen.getByText("image/png")).toBeTruthy();
    expect(await screen.findByText(/asset-2/)).toBeTruthy();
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

    fireEvent.click(await screen.findByText(BACKGROUND.label));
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
