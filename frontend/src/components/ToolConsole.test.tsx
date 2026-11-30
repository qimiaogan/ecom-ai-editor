import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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

vi.mock("../api/client", () => ({
  listTools: vi.fn(),
  listBgAssets: vi.fn(),
  uploadBgAsset: vi.fn(),
  deleteBgAsset: vi.fn(),
  runTool: vi.fn(),
}));

import * as api from "../api/client";

const listTools = api.listTools as unknown as ReturnType<typeof vi.fn>;
const listBgAssets = api.listBgAssets as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  listTools.mockResolvedValue([ERASE]);
  listBgAssets.mockResolvedValue([]);
});

describe("ToolConsole 首屏渲染（白屏回归）", () => {
  it("首屏渲染不抛错，能显示后端返回的工具", async () => {
    render(<ToolConsole imageId={null} imageUrl={null} onResult={() => {}} />);
    expect(await screen.findByText(ERASE.label)).toBeTruthy();
  });
});
