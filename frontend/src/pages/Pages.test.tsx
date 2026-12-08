import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "./LandingPage";
import AuthPage from "./AuthPage";
import CreatePage from "./CreatePage";
import * as api from "../api/client";

function EditorQuery() {
  return <div data-testid="editor-query">{useLocation().search}</div>;
}

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof api>();
  return { ...actual, login: vi.fn(), register: vi.fn(), uploadImage: vi.fn() };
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

  it("@p3b 注册模式调用 register 并写入 token", async () => {
    (api.register as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      username: "owner", access_token: "t", token_type: "bearer",
    });
    render(<MemoryRouter initialEntries={["/auth"]}>
      <Routes><Route path="/auth" element={<AuthPage />} /><Route path="/" element={<div>工作台</div>} /></Routes>
    </MemoryRouter>);
    fireEvent.click(screen.getByTestId("auth-mode"));
    fireEvent.change(screen.getByTestId("auth-user"), { target: { value: "owner" } });
    fireEvent.change(screen.getByTestId("auth-pwd"), { target: { value: "StrongPass123!" } });
    fireEvent.click(screen.getByTestId("auth-submit"));
    await waitFor(() => expect(api.register).toHaveBeenCalledWith("owner", "StrongPass123!"));
  });

  it("@p3c 注册失败仅展示固定文案，不回显服务端原文", async () => {
    (api.register as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("409 internal path /secret"));
    render(<MemoryRouter initialEntries={["/auth"]}>
      <Routes><Route path="/auth" element={<AuthPage />} /><Route path="/" element={<div>工作台</div>} /></Routes>
    </MemoryRouter>);
    fireEvent.click(screen.getByTestId("auth-mode"));
    fireEvent.click(screen.getByTestId("auth-submit"));
    await waitFor(() => expect(screen.getByTestId("auth-error").textContent).toContain("用户名已存在"));
    expect(screen.getByTestId("auth-error").textContent).not.toContain("/secret");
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

  it("@p7 上传后把 prompt 和 tool 透传到工作台", async () => {
    (api.login as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ access_token: "t", token_type: "bearer" });
    (api.uploadImage as unknown as ReturnType<typeof vi.fn>).mockResolvedValue("img-1");
    render(<MemoryRouter initialEntries={["/create?prompt=红底&tool=erase"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/editor" element={<EditorQuery />} />
      </Routes>
    </MemoryRouter>);
    const file = new File(["x"], "x.png", { type: "image/png" });
    fireEvent.change(screen.getByTestId("create-file"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByTestId("editor-query")).toBeTruthy());
    expect(screen.getByTestId("editor-query").textContent).toContain("prompt=");
    expect(screen.getByTestId("editor-query").textContent).toContain("tool=erase");
  });

  it("@p6 创作页生成按钮真跳文生图工具并带 prompt", () => {
    const routeTree = (
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/editor" element={<EditorQuery />} />
        <Route path="/" element={<div data-testid="home-route">首页</div>} />
      </Routes>
    );
    const generate = render(<MemoryRouter initialEntries={["/create?prompt=%E9%A9%AC%E5%85%8B%E6%9D%AF"]}>{routeTree}</MemoryRouter>);
    fireEvent.change(screen.getByTestId("create-prompt"), { target: { value: "马克杯主图" } });
    fireEvent.click(screen.getByTestId("create-generate"));
    const query = screen.getByTestId("editor-query").textContent || "";
    expect(query).toContain("tool=text_to_image");
    expect(query).toContain("prompt=");
    generate.unmount();

    render(<MemoryRouter initialEntries={["/create"]}>{routeTree}</MemoryRouter>);
    fireEvent.click(screen.getByTestId("create-workbench"));
    expect(screen.getByTestId("editor-query")).toBeTruthy();
  });
});
