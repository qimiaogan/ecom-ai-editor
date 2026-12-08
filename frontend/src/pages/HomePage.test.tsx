import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HOME_TEMPLATES } from "../data/home";
import HomePage from "./HomePage";

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe("工作台首页", () => {
  it("@s6 首页有本地静态赞助位", () => {
    renderHome();
    const banner = screen.getByTestId("sponsor-banner");
    expect(banner.textContent).toContain("赞助");
    expect(banner.querySelector("img")?.getAttribute("src")).toContain("/ads/");
  });

  it("@s8 首屏提供开始修图与上传图片主入口", () => {
    renderHome();
    expect(screen.getByTestId("home-start-retouch").getAttribute("href")).toBe("/editor");
    expect(screen.getByTestId("home-upload-image").getAttribute("href")).toBe("/create");
  });

  it("@s1 渲染 4 张营销日历卡", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-campaign").length).toBe(4);
  });

  it("@s2 渲染 3 组工具入口", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-tool-group").length).toBe(3);
  });

  it("@s3 默认渲染 12 张效果图", () => {
    renderHome();
    expect(document.querySelectorAll(".hp-template-card").length).toBe(12);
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
  });

  it("@s9 工具卡携带 tool 与 prompt 直接进入工作台", () => {
    renderHome();
    const tool = document.querySelector(".hp-tool") as HTMLAnchorElement;
    expect(tool.getAttribute("href")).toContain("/editor?tool=");
    expect(tool.getAttribute("href")).toContain("&prompt=");
  });
});
