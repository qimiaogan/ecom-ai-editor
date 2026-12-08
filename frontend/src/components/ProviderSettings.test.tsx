import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProviderSettings from "./ProviderSettings";

vi.mock("../api/client", () => ({
  getProviderConfig: vi.fn(),
  setProviderConfig: vi.fn(),
  clearProviderConfig: vi.fn(),
}));

import * as api from "../api/client";

const getConfig = api.getProviderConfig as unknown as ReturnType<typeof vi.fn>;
const setConfig = api.setProviderConfig as unknown as ReturnType<typeof vi.fn>;
const clearConfig = api.clearProviderConfig as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  getConfig.mockReturnValue({ provider: null, apiKey: null });
});

describe("ProviderSettings BYOK", () => {
  it("@s4 保存 Key 后清空输入框并只显示已配置状态", () => {
    render(<ProviderSettings />);
    fireEvent.click(screen.getByTestId("provider-settings-open"));
    fireEvent.change(screen.getByTestId("provider-name"), { target: { value: "dashscope" } });
    fireEvent.change(screen.getByTestId("provider-key"), { target: { value: "sk-secret-123" } });
    fireEvent.click(screen.getByTestId("provider-save"));

    expect(setConfig).toHaveBeenCalledWith("dashscope", "sk-secret-123");
    expect((screen.getByTestId("provider-key") as HTMLInputElement).value).toBe("");
    expect(screen.getByTestId("provider-status").textContent).toContain("仅本会话");
  });

  it("@s4 清除 Key 后立即更新状态", () => {
    getConfig.mockReturnValue({ provider: "dashscope", apiKey: "sk-secret-123" });
    render(<ProviderSettings />);
    fireEvent.click(screen.getByTestId("provider-settings-open"));
    fireEvent.click(screen.getByTestId("provider-clear"));
    expect(clearConfig).toHaveBeenCalled();
    expect(screen.getByTestId("provider-status").textContent).toContain("未配置");
  });

  it("@s4 Key 只展示为密码框，不回显明文", () => {
    getConfig.mockReturnValue({ provider: "dashscope", apiKey: "sk-secret-123" });
    render(<ProviderSettings />);
    fireEvent.click(screen.getByTestId("provider-settings-open"));
    expect((screen.getByTestId("provider-key") as HTMLInputElement).type).toBe("password");
    expect(document.body.textContent).not.toContain("sk-secret-123");
  });
});
