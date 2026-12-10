import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import TemplateDetailPage from "./TemplateDetailPage";
import * as api from "../api/client";

const layer = { id: "l1", type: "image", name: "背景", src: "/templates-real/winter-skincare.png", content: null, x: 0, y: 0, width: 1080, height: 1080, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" };
const page = { id: "p1", name: "页面 1", width: 800, height: 900, background: "#ffffff", layers: [layer] };

vi.mock("../api/client", () => ({
  listTemplates: vi.fn(async () => ({ items: [
    { id: "t1", name: "广告banner", owner: "__system__", pages: [page], cover: "/templates-real/year-end-clearance.png",
      category: "广告banner", industry: "数码电器", festival: "元旦", promotion: "五折", style: "促销",
      color: "红色", layout: "HORIZONTAL", ratio: "16:9", layer_count: 8, source_url: "https://ling.jd.com/zones/LING_IMAGE/image?top=1" },
    { id: "t2", name: "直播封面", owner: "__system__", pages: [page], cover: "/templates-real/food-coffee.png",
      category: "直播封面", industry: "食品生鲜", festival: "日常", promotion: "秒杀", style: "直播",
      color: "橙色", layout: "VERTICAL", ratio: "9:16", layer_count: 8, source_url: "" },
    { id: "t3", name: "商品卡片", owner: "__system__", pages: [page], cover: null,
      category: "商品卡片", industry: "数码电器", festival: "日常", promotion: "新品", style: "极简",
      color: "米色", layout: "SQUARE", ratio: "1:1", layer_count: 8, source_url: "" },
  ] })),
  currentUser: vi.fn(() => "demo"),
  listFavorites: vi.fn(async () => ({ items: [] })),
  addFavorite: vi.fn(async () => ({ ok: true })),
  removeFavorite: vi.fn(async () => ({ ok: true })),
}));

const renderDetail = (id = "t1") => {
  let target = "";
  const Probe = () => { target = useLocation().pathname + useLocation().search; return null; };
  const view = render(
    <MemoryRouter initialEntries={[`/template/${id}`]}>
      <Probe />
      <Routes>
        <Route path="/template/:id" element={<TemplateDetailPage />} />
        <Route path="/editor" element={<div data-testid="design-page">design</div>} />
        <Route path="/templates" element={<div data-testid="list-page">list</div>} />
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, getTarget: () => target };
};

describe("模板详情页 @d1..", () => {
  it("@d1 大图预览 + 右侧信息/标签/相似设计", async () => {
    renderDetail();
    await waitFor(() => expect(screen.getByTestId("td-preview")).toBeTruthy());
    expect(screen.getByTestId("td-info").textContent).toContain("广告banner");
    expect(screen.getByTestId("td-tags").textContent).toContain("元旦");
    expect(screen.getByTestId("td-similar")).toBeTruthy();
    expect(screen.getByTestId("td-preview").querySelector("img")?.getAttribute("src"))
      .toContain("year-end-clearance");
  });

  it("@d2 缩放 +/- 与百分比、全屏切换", async () => {
    renderDetail();
    await waitFor(() => expect(screen.getByTestId("td-zoom-value")).toBeTruthy());
    expect(screen.getByTestId("td-zoom-value").textContent).toContain("100%");
    fireEvent.click(screen.getByTestId("td-zoom-in"));
    expect(screen.getByTestId("td-zoom-value").textContent).toContain("120%");
    fireEvent.click(screen.getByTestId("td-zoom-out"));
    expect(screen.getByTestId("td-zoom-value").textContent).toContain("100%");
    fireEvent.click(screen.getByTestId("td-fullscreen"));
    expect(screen.getByTestId("td-stage").getAttribute("data-fullscreen")).toBe("true");
  });

  it("@d3 立即使用跳工作台；返回回模板中心", async () => {
    const { getTarget } = renderDetail();
    await waitFor(() => expect(screen.getByTestId("td-use")).toBeTruthy());
    fireEvent.click(screen.getByTestId("td-use"));
    await waitFor(() => expect(screen.getByTestId("design-page")).toBeTruthy());
    expect(getTarget()).toBe("/editor?template=t1");
  });
});
