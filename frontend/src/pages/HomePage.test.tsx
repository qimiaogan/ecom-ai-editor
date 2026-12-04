import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import HomePage from "./HomePage";

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe("工作台首页", () => {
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
    const cards = document.querySelectorAll(".hp-template-card");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThan(12);
  });

  it("@s5 搜索按标题/标签/提示词过滤", () => {
    renderHome();
    fireEvent.change(screen.getByTestId("home-search"), { target: { value: "耳机" } });
    expect(document.querySelectorAll(".hp-template-card").length).toBe(1);
  });

  it("@s6 点击效果图携带 prompt 与模板 id 进入创作页", () => {
    renderHome();
    const card = document.querySelector(".hp-template-card") as HTMLAnchorElement;
    expect(card.getAttribute("href")).toContain("/create?prompt=");
    expect(card.getAttribute("href")).toContain("&template=");
  });
});
