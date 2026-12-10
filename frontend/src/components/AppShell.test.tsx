import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppShell from "./AppShell";

describe("AppShell", () => {
  it("统一品牌 / 顶栏 / 侧栏结构：brand.svg + 6 项带图标导航", () => {
    render(
      <MemoryRouter>
        <AppShell actions={<span data-testid="slot-actions">操作区</span>}>主内容</AppShell>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("app-shell")).toBeTruthy();
    expect(screen.getByTestId("brand-mark").getAttribute("src")).toBe("/icons/brand.svg");
    expect(screen.getByText("RetouchBench")).toBeTruthy();
    expect(screen.getByTestId("slot-actions").textContent).toBe("操作区");
    expect(screen.getByText("主内容")).toBeTruthy();
    const nav = screen.getByTestId("side-nav");
    expect(nav.querySelectorAll("a")).toHaveLength(6);
    expect([...nav.querySelectorAll("a")].every((a) => a.querySelector(".nav-icon"))).toBe(true);
  });

  it("保留页面既有选择器兼容层（className / testId）", () => {
    render(
      <MemoryRouter>
        <AppShell
          brandTestId="tc-brand-mark"
          topbarClassName="home-topbar"
          sidebarClassName="tc-nav home-sidebar"
          sidebarTestId="home-sidebar"
          sidebarLabel="首页导航"
          mainClassName="home-main"
          mainTestId="library-page"
        >
          内容
        </AppShell>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("tc-brand-mark")).toBeTruthy();
    expect(document.querySelector(".app-topbar.home-topbar")).toBeTruthy();
    expect(document.querySelector(".app-sidebar.tc-nav.home-sidebar")).toBeTruthy();
    expect(screen.getByTestId("home-sidebar").getAttribute("aria-label")).toBe("首页导航");
    expect(document.querySelector("main.app-main.home-main")).toBeTruthy();
    expect(screen.getByTestId("library-page")).toBeTruthy();
  });
});
