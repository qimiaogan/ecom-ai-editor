import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppSideNav, { SIDE_NAV_ITEMS } from "./AppSideNav";

const LABELS = ["热门推荐", "模板中心", "我的空间", "素材库", "收藏夹", "回收站"];

describe("AppSideNav", () => {
  it("提供统一的 6 个入口，顺序固定（最近使用已按用户要求移除）", () => {
    render(<MemoryRouter><AppSideNav /></MemoryRouter>);
    const nav = screen.getByTestId("side-nav");
    expect(SIDE_NAV_ITEMS.map((i) => i.label)).toEqual(LABELS);
    LABELS.forEach((label) => expect(nav.textContent).toContain(label));
  });

  it("每个入口都有可点击链接与目标地址", () => {
    render(<MemoryRouter><AppSideNav /></MemoryRouter>);
    const nav = screen.getByTestId("side-nav");
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links).toHaveLength(LABELS.length);
    // 主导航在前，「我的内容」分组（我的空间/收藏夹/回收站）在后
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/", "/templates", "/library/assets",
      "/space", "/library/favorites", "/library/recycle",
    ]);
  });

  it("按当前路由高亮对应入口", () => {
    render(<MemoryRouter initialEntries={["/library/favorites"]}><AppSideNav /></MemoryRouter>);
    const active = screen.getByTestId("side-nav").querySelector("a.active");
    expect(active?.textContent).toBe("收藏夹");
  });

  it("@ui 我的空间/收藏夹/回收站归入「我的内容」分组并带图标（参考图布局）", () => {
    render(<MemoryRouter><AppSideNav icons /></MemoryRouter>);
    const nav = screen.getByTestId("side-nav");
    const group = screen.getByTestId("side-nav-group-mine");
    expect(group.textContent).toContain("我的内容");
    const mineLinks = [...group.querySelectorAll("a")];
    expect(mineLinks.map((a) => a.textContent?.trim())).toEqual(["我的空间", "收藏夹", "回收站"]);
    expect(mineLinks.every((a) => a.querySelector(".nav-icon"))).toBe(true);
    // 主导航三项不在该分组内
    expect(nav.querySelector('a[href="/templates"]')?.closest('[data-testid="side-nav-group-mine"]')).toBeNull();
  });

  it("@ui 「我的内容」分组在所有页面竖向排列（统一外壳不得把链接挤成一行）", () => {
    // 真机复现：原 SpacePage 的 .nav-group-mine 为 block/row、链接 display:inline，
    // 「我的空间」与「收藏夹」同挤一行。样式已抽到 AppShell.css，断言锁新位置。
    const appCss = readFileSync(resolve(process.cwd(), "src/app.css"), "utf8");
    const shellCss = readFileSync(resolve(process.cwd(), "src/components/AppShell.css"), "utf8");
    expect(appCss).toMatch(/\.nav-group-mine\s*\{[^}]*display:\s*flex/);
    expect(appCss).toMatch(/\.nav-group-mine\s*\{[^}]*flex-direction:\s*column/);
    expect(shellCss).toMatch(/\.app-sidebar\s+a\s*\{[^}]*display:\s*flex/);
    expect(shellCss).toMatch(/\.app-sidebar\s+a\s*\{[^}]*align-items:\s*center/);
  });
});
