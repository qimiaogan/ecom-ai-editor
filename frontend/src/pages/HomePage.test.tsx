import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HOME_TEMPLATES } from "../data/home";
import HomePage from "./HomePage";

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe("素材首页（企业级 IA）", () => {
  it("@s6 首页有本地静态赞助位且在页脚", () => {
    renderHome();
    const banner = screen.getByTestId("sponsor-banner");
    expect(banner.textContent).toContain("赞助");
    expect(banner.querySelector("img")?.getAttribute("src")).toContain("/ads/");
    expect(banner.closest(".home-footer")).not.toBeNull();
  });

  it("@n1 左侧导航只有 4 个真入口", () => {
    renderHome();
    const nav = screen.getByTestId("home-sidebar");
    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent);
    expect(labels).toEqual(["素材首页", "修图工作台", "我的素材", "最近使用"]);
    expect(nav.querySelector("a[href='/editor']")).not.toBeNull();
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
});
