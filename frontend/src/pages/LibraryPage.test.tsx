import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import LibraryPage from "./LibraryPage";

vi.mock("../api/client", () => ({
  listUserAssets: vi.fn(async () => ({ items: [] })),
  listFavorites: vi.fn(async () => ({ items: [] })),
  listRecycle: vi.fn(async () => ({ items: [] })),
  addFavorite: vi.fn(async () => ({ ok: true })),
  removeFavorite: vi.fn(async () => ({ ok: true })),
  deleteUserAsset: vi.fn(async () => ({ id: "x" })),
  restoreRecycle: vi.fn(async () => ({ ok: true })),
  purgeRecycle: vi.fn(async () => ({ ok: true })),
}));

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}><LibraryPage /></MemoryRouter>
);

describe("LibraryPage 三 Tab（@s8）", () => {
  it("@s8 我的空间：渲染资产区与统一 6 项侧栏（最近使用已移除）", () => {
    renderAt("/library/assets");
    expect(document.querySelector('[data-testid="lib-assets"]')).not.toBeNull();
    expect(document.querySelectorAll(".lib-nav a").length).toBe(6);
    expect(document.querySelector(".lib-nav a.active")?.textContent).toBe("素材库");
    expect([...document.querySelectorAll(".lib-nav a")]
      .find((a) => a.textContent === "模板中心")?.getAttribute("href")).toBe("/templates");
  });

  it("@s8 收藏夹：按路径切换 tab 与标题", () => {
    renderAt("/library/favorites");
    expect(document.querySelector('[data-testid="lib-favorites"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="lib-assets"]')).toBeNull();
    expect(document.querySelector(".lib-nav a.active")?.textContent).toBe("收藏夹");
  });

  it("@s8 回收站：按路径切换 tab 与标题", () => {
    renderAt("/library/recycle");
    expect(document.querySelector('[data-testid="lib-recycle"]')).not.toBeNull();
    expect(document.querySelector(".lib-nav a.active")?.textContent).toBe("回收站");
  });
});
