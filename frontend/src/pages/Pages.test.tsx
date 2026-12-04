import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "./LandingPage";
import AuthPage from "./AuthPage";
import CreatePage from "./CreatePage";
import * as api from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof api>();
  return { ...actual, login: vi.fn(), uploadImage: vi.fn() };
});

describe("多页面产品结构", () => {
  beforeEach(() => vi.clearAllMocks());

  it("@p1 首页展示营销首屏与进入工作台入口", () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>);
    expect(screen.getByText(/一句话，交付/)).toBeTruthy();
    expect(screen.getByTestId("landing-prompt")).toBeTruthy();
    expect(screen.getByTestId("landing-upload")).toBeTruthy();
    expect(screen.getByTestId("landing-start")).toBeTruthy();
  });

  it("@p2 首页示例提示词写入输入框", () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>);
    fireEvent.click(screen.getByText("商品主图"));
    expect((screen.getByTestId("landing-prompt") as HTMLTextAreaElement).value).toBe("商品主图");
  });

  it("@p3 登录页预填演示账号并调用 login", async () => {
    (api.login as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ access_token: "t", token_type: "bearer" });
    const { container } = render(<MemoryRouter initialEntries={["/auth"]}>
      <Routes><Route path="/auth" element={<AuthPage />} /><Route path="/" element={<div>工作台</div>} /></Routes>
    </MemoryRouter>);
    expect((screen.getByTestId("auth-user") as HTMLInputElement).value).toBe("demo");
    fireEvent.click(screen.getByTestId("auth-submit"));
    await waitFor(() => expect(api.login).toHaveBeenCalledWith("demo", "demo1234"));
  });

  it("@p4 创作页比例/数量切换与上传入口", () => {
    render(<MemoryRouter><CreatePage /></MemoryRouter>);
    expect(screen.getByTestId("create-prompt")).toBeTruthy();
    expect(screen.getByTestId("create-upload")).toBeTruthy();
    fireEvent.click(screen.getByText("9:16"));
    expect(screen.getByText("9:16").className).toContain("active");
    fireEvent.click(screen.getByText("4"));
    expect(screen.getByText("4").className).toContain("active");
  });

  it("@p5 创作页 URL prompt 参数回填", () => {
    render(<MemoryRouter initialEntries={["/create?prompt=%E7%BA%A2%E5%BA%95"]}>
      <CreatePage />
    </MemoryRouter>);
    expect((screen.getByTestId("create-prompt") as HTMLTextAreaElement).value).toBe("红底");
  });
});
