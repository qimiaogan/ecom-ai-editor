import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { HOME_TEMPLATES } from "../data/home";
import HomePage from "./HomePage";

vi.mock("../api/client", () => ({
  currentUser: vi.fn(() => null),
  fetchMe: vi.fn(async () => ({ username: "demo", is_admin: false })),
  fetchCmsMaterials: vi.fn(async () => ({ items: [] })),  // 回落静态
  cmsAssetUrl: vi.fn((id: string) => `/api/cms/assets/${id}`),
  createUserAsset: vi.fn(async () => ({ id: "ua-1" })),
}));

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe("素材首页（企业级 IA）", () => {
  it("@s6 首页有本地静态赞助位且在页脚", () => {
    renderHome();
    const banner = screen.getByTestId("sponsor-banner");
    expect(banner.textContent).toContain("赞助");
    expect(banner.querySelector("img")?.getAttribute("src")).toContain("/ads/");
    expect(banner.closest(".home-footer")).not.toBeNull();
  });

  it("@s2 左侧导航是内容管理 5 项，无修图工作台", () => {
    renderHome();
    const nav = screen.getByTestId("home-sidebar");
    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent);
    expect(labels).toEqual(["热门推荐", "模板中心", "我的空间", "收藏夹", "回收站"]);
    expect(nav.querySelector("a[href='/editor']")).toBeNull();
    expect(nav.querySelector("a[href='/library/assets']")).not.toBeNull();
  });

  it("@s1 工具区 6 张 SVG 图标卡直达真实工具", () => {
    renderHome();
    const cards = [...document.querySelectorAll(".hp-tool-card")] as HTMLAnchorElement[];
    expect(cards.length).toBe(6);
    const tools = ["matting", "deliver", "text_to_image", "erase", "adjust", "outpaint"];
    for (let i = 0; i < cards.length; i++) {
      expect(cards[i].getAttribute("href")).toBe(`/editor?tool=${tools[i]}`);
      expect(cards[i].querySelector("img")?.getAttribute("src")).toMatch(/^\/icons\/tools\/[^.]+\.svg$/);
    }
  });

  it("@n1 删掉修图 Hero 与常用工具九宫格", () => {
    renderHome();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(document.querySelectorAll(".hp-tool-group").length).toBe(0);
  });

  it("@n2 首屏有上传区与最近编辑", () => {
    renderHome();
    expect(screen.getByTestId("home-upload-zone")).toBeTruthy();
    expect(screen.getByTestId("home-recent")).toBeTruthy();
  });

  it("@s3 默认渲染 12 张效果图", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-template-card").length).toBe(12);
  });

  it("@s6 接口驱动：成功时素材来自 CMS 接口（不是静态数据）", async () => {
    const api = await import("../api/client");
    (api.fetchCmsMaterials as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      items: [{ id: "cms-remote-1", title: "后台素材", category: "商品主图", prompt: "后台提示词",
        ratio: "1:1", tag: "新", cover_asset_id: "cms-cover", thumb_asset_id: "cms-thumb",
        status: "published", sort_order: 1, updated_at: 0 }],
    });
    renderHome();
    await vi.waitFor(() => {
      const card = document.querySelector('[data-testid="template-cms-remote-1"]');
      expect(card).not.toBeNull();
      expect(card?.querySelector("img")?.getAttribute("src")).toBe("/api/cms/assets/cms-thumb");
    });
    (api.fetchCmsMaterials as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [] });
  });

  it("@s6 接口失败回落静态数据，不白屏", async () => {
    const api = await import("../api/client");
    (api.fetchCmsMaterials as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("offline"));
    renderHome();
    await vi.waitFor(() => {
      expect(document.querySelectorAll(".hp-template-card").length).toBe(12);
      expect(document.querySelector('[data-testid="template-new-year-gift"]')).not.toBeNull();
    });
    (api.fetchCmsMaterials as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [] });
  });

  it("@n4 首页卡片加载 webp 缩略图（非 1MB 大图）", () => {
    renderHome();
    const imgs = [...document.querySelectorAll(".hp-template-card img")] as HTMLImageElement[];
    expect(imgs.length).toBe(12);
    for (const img of imgs) {
      expect(img.getAttribute("src")).toMatch(/\/templates-real\/thumbs\/[^.]+\.webp$/);
    }
  });

  it("@s4 分类筛选只显示该分类效果图", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "美妆" }));
    const cards = [...document.querySelectorAll(".hp-template-card")];
    const expected = HOME_TEMPLATES.filter((t) => t.category === "美妆").map((t) => `template-${t.id}`);
    expect(cards.length).toBe(expected.length);
    expect(cards.map((c) => c.getAttribute("data-testid")).sort()).toEqual(expected.sort());
  });

  it("@s7 品牌分类有可展示效果图，不出现死 Tab", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "品牌" }));
    expect(document.querySelectorAll(".hp-template-card").length).toBe(1);
    expect(screen.queryByText("没有匹配的效果图，换个关键词试试。")).toBeNull();
  });

  it("@s5 搜索按标题/标签/提示词过滤", () => {
    renderHome();
    fireEvent.change(screen.getByTestId("home-search"), { target: { value: "耳机" } });
    expect(document.querySelectorAll(".hp-template-card").length).toBe(1);
  });

  it("@s6 点击效果图携带 prompt 与模板 id 直接进入工作台", () => {
    renderHome();
    const card = document.querySelector(".hp-template-card") as HTMLAnchorElement;
    expect(card.getAttribute("href")).toContain("/editor?prompt=");
    expect(card.getAttribute("href")).toContain("&template=");
    expect(card.querySelector(".hp-card-action")?.textContent).toContain("用这个修图");
  });

  it("@s7-reg 点击模板卡自动登记进我的空间，登记失败不阻断进入工作台", async () => {
    const api = await import("../api/client");
    const reg = api.createUserAsset as unknown as ReturnType<typeof vi.fn>;
    reg.mockResolvedValueOnce({ id: "ua-template" });
    renderHome();
    const card = document.querySelector(".hp-template-card") as HTMLAnchorElement;
    expect(() => fireEvent.click(card)).not.toThrow();
    await vi.waitFor(() => expect(reg).toHaveBeenCalledWith(expect.objectContaining({
      source: "template", ref_asset_id: HOME_TEMPLATES[0].id,
    })));
    reg.mockRejectedValueOnce(new Error("offline"));
    const second = document.querySelectorAll(".hp-template-card")[1] as HTMLAnchorElement;
    expect(() => fireEvent.click(second)).not.toThrow();
  });
});
