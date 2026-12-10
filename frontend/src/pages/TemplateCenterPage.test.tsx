import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import TemplateCenterPage from "./TemplateCenterPage";
import * as api from "../api/client";

const layer = { id: "l1", type: "image", name: "背景", src: "/templates-real/winter-skincare.png", content: null, x: 0, y: 0, width: 1080, height: 1080, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" };
const page = { id: "p1", name: "页面 1", width: 1080, height: 1080, background: "#ffffff", layers: [layer] };

vi.mock("../api/client", () => ({
  listTemplates: vi.fn(async () => ({ items: [
    { id: "t1", name: "广告banner", owner: "__system__", pages: [page], cover: "/templates-real/year-end-clearance.png",
      category: "广告banner", industry: "数码电器", festival: "元旦", promotion: "五折", style: "促销",
      color: "红色", layout: "HORIZONTAL", ratio: "16:9", layer_count: 8, source_url: "https://ling.jd.com/zones/LING_IMAGE/image?top=1" },
    { id: "t2", name: "直播封面", owner: "__system__", pages: [page], cover: "/templates-real/food-coffee.png",
      category: "直播封面", industry: "食品生鲜", festival: "日常", promotion: "秒杀", style: "直播",
      color: "橙色", layout: "VERTICAL", ratio: "9:16", layer_count: 8, source_url: "https://ling.jd.com/zones/LING_IMAGE/image?top=2" },
    { id: "t3", name: "商品卡片", owner: "__system__", pages: [page], cover: null,
      category: "商品卡片", industry: "数码电器", festival: "日常", promotion: "新品", style: "极简",
      color: "米色", layout: "SQUARE", ratio: "1:1", layer_count: 8, source_url: "https://ling.jd.com/zones/LING_IMAGE/image?top=3" },
  ] })),
  currentUser: vi.fn(() => "demo"),
  listFavorites: vi.fn(async () => ({ items: [] })),
  addFavorite: vi.fn(async () => ({ ok: true })),
  removeFavorite: vi.fn(async () => ({ ok: true })),
}));

const listTemplates = api.listTemplates as unknown as ReturnType<typeof vi.fn>;

const manyItems = (count: number) => Array.from({ length: count }, (_, i) => ({
  id: `m${i}`, name: `模板${i}`, owner: "__system__", pages: [page], cover: `/templates-real/food-coffee.png`,
  category: "商品主图", industry: "食品饮料", festival: "日常", promotion: "新品", style: "极简",
  color: "米色", layout: "方形", ratio: "1:1", layer_count: 8, source_url: "https://ling.jd.com/zones/LING_IMAGE/image",
}));

const renderPage = () => render(<MemoryRouter><TemplateCenterPage /></MemoryRouter>);

describe("模板中心列表页（@sc1..@sc4）", () => {
  it("@chrome 模板中心与热门推荐共用一致的顶栏/侧栏视觉（不再突兀）", async () => {
    renderPage();
    // 与首页同款：品牌图标 + 搜索框 + 登录按钮 + 带图标的统一侧栏
    expect(screen.getByTestId("tc-brand-mark").getAttribute("src")).toContain("brand.svg");
    expect(screen.getByTestId("tc-login")).toBeTruthy();
    const nav = screen.getByTestId("side-nav");
    expect(nav.querySelectorAll(".nav-icon").length).toBeGreaterThanOrEqual(6);
  });

  it("@ui 首屏筛选默认收起且加载期显示骨架（不是「共 0 个模板」），避免页面跳变", async () => {
    let resolveList: ((v: unknown) => void) | undefined;
    (api.listTemplates as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise((r: (v: unknown) => void) => { resolveList = r; }));
    renderPage();
    const toggle = screen.getByTestId("tc-filter-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("tc-loading")).toBeTruthy();
    // 加载期计数区 hidden（不是显示"共 0 个模板"）
    expect(screen.getByTestId("tc-count").closest("[hidden]")).toBeTruthy();
    // 数据到达后骨架消失、计数与卡片出现
    resolveList?.({ items: [{ id: "t1", name: "广告banner", owner: "__system__", pages: [page],
      cover: null, category: "广告banner", industry: "数码电器", festival: "元旦", promotion: "五折",
      style: "促销", color: "红色", layout: "HORIZONTAL", ratio: "16:9", layer_count: 8, source_url: "" }] });
    await waitFor(() => expect(screen.queryByTestId("tc-loading")).toBeNull());
    expect(screen.getByTestId("tc-count").textContent).toContain("共 1 个模板");
  });

  it("@sc1 渲染搜索框、筛选行与模板卡片网格", async () => {
    renderPage();
    expect(await screen.findByTestId("tc-search")).toBeTruthy();
    for (const label of ["模板分类", "使用行业", "电商节日", "促销方式", "创意形式", "颜色", "版式", "尺寸"]) {
      expect(screen.getByTestId(`tc-filter-${label}`)).toBeTruthy();
    }
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    expect(screen.getByTestId("tc-card-t1")).toBeTruthy();
    expect(screen.getByTestId("tc-sort")).toBeTruthy();
  });

  it("@sc2 搜索按名称命中，清空后恢复全部", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "广告banner" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
    expect(screen.getByTestId("tc-card-t1")).toBeTruthy();
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
  });

  it("@sc3 使用行业筛选生效且可与搜索叠加", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    fireEvent.click(screen.getByTestId("tc-filter-使用行业-数码电器"));
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(2));
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "商品卡片" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
    expect(screen.getByTestId("tc-card-t3")).toBeTruthy();
  });

  it("@sc4 版式筛选生效，排序切换不改变命中集", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    fireEvent.click(screen.getByTestId("tc-filter-版式-竖版"));
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
    expect(screen.getByTestId("tc-card-t2")).toBeTruthy();
    fireEvent.change(screen.getByTestId("tc-sort"), { target: { value: "USAGE" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
  });

  it("@b1 无封面模板仍显示占位块，@b2 空结果显示空态", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    expect(screen.getByTestId("tc-cover-t3")).toBeTruthy();
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "不存在的模板" } });
    await waitFor(() => expect(screen.getByTestId("tc-empty")).toBeTruthy());
  });

  it("筛选默认收起，可展开查看全部筛选项（新契约）", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    const toggle = screen.getByTestId("tc-filter-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("tc-filters").className).toContain("collapsed");
    fireEvent.click(toggle);
    expect(screen.getByTestId("tc-filter-toggle").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("tc-filters").className).not.toContain("collapsed");
  });

  it("接口失败时显示错误提示，不白屏", async () => {
    listTemplates.mockRejectedValueOnce(new Error("boom"));
    renderPage();
    expect(await screen.findByTestId("tc-error")).toBeTruthy();
  });

  it("@sc6 卡片展示节日标签，一眼认出是 618 / 双11 的模板", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    expect(screen.getByTestId("tc-card-t1").textContent).toContain("元旦");
    // 日常模板不显示"日常"标签
    expect(screen.getByTestId("tc-card-t2").textContent).not.toContain("日常");
  });

  it("@sc7 搜索节日词能命中该节日模板", async () => {
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "元旦" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
    expect(screen.getByTestId("tc-card-t1")).toBeTruthy();
  });

  it("@sc8 模板过多时分页展示，可加载更多", async () => {
    listTemplates.mockResolvedValueOnce({ items: manyItems(30) } as never);
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(24));
    expect(screen.getByTestId("tc-count").textContent).toContain("30");
    fireEvent.click(screen.getByTestId("tc-load-more"));
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(30));
    expect(screen.queryByTestId("tc-load-more")).toBeNull();
  });

  it("@sc9 搜索后分页重置回第一页", async () => {
    listTemplates.mockResolvedValueOnce({ items: manyItems(30) } as never);
    renderPage();
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(24));
    fireEvent.click(screen.getByTestId("tc-load-more"));
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(30));
    fireEvent.change(screen.getByTestId("tc-search"), { target: { value: "模板0" } });
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(1));
  });

  it("@sc5 点卡片进详情；立即使用进工作台；多选批量进工作台（新契约）", async () => {
    let target = "";
    const Probe = () => { target = useLocation().pathname + useLocation().search; return null; };
    render(
      <MemoryRouter initialEntries={["/templates"]}>
        <Probe />
        <Routes>
          <Route path="/templates" element={<TemplateCenterPage />} />
          <Route path="/template/:id" element={<div data-testid="detail-page">detail</div>} />
          <Route path="/editor" element={<div data-testid="design-page">design</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(document.querySelectorAll('[data-testid^="tc-card-"]').length).toBe(3));
    fireEvent.click(screen.getByTestId("tc-card-t1"));
    await waitFor(() => expect(screen.getByTestId("detail-page")).toBeTruthy());
    expect(target).toBe("/template/t1");
  });

  it("@sc10 立即使用按钮直达工作台，不进详情", async () => {
    let target = "";
    const Probe = () => { target = useLocation().pathname + useLocation().search; return null; };
    render(
      <MemoryRouter initialEntries={["/templates"]}>
        <Probe />
        <Routes>
          <Route path="/templates" element={<TemplateCenterPage />} />
          <Route path="/editor" element={<div data-testid="design-page">design</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("tc-use-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tc-use-t1"));
    await waitFor(() => expect(screen.getByTestId("design-page")).toBeTruthy());
    expect(target).toBe("/editor?template=t1");
  });

  it("@sc11 多选模板后批量进入工作台，参数含全部选中 id", async () => {
    let target = "";
    const Probe = () => { target = useLocation().pathname + useLocation().search; return null; };
    render(
      <MemoryRouter initialEntries={["/templates"]}>
        <Probe />
        <Routes>
          <Route path="/templates" element={<TemplateCenterPage />} />
          <Route path="/editor" element={<div data-testid="design-page">design</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("tc-select-t1")).toBeTruthy());
    fireEvent.click(screen.getByTestId("tc-select-t1"));
    fireEvent.click(screen.getByTestId("tc-select-t2"));
    fireEvent.click(screen.getByTestId("tc-batch-use"));
    await waitFor(() => expect(screen.getByTestId("design-page")).toBeTruthy());
    expect(target).toBe("/editor?templates=t1%2Ct2");
  });
});
