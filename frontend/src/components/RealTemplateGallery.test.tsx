import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RealTemplateGallery from "./RealTemplateGallery";
import type { TrueTemplate } from "../api/client";

function tpl(id: string, name: string, category: string): TrueTemplate {
  return {
    id, name, owner: "sys", cover: `/${id}.webp`, category,
    pages: [{ id: "p", name: "页", width: 800, height: 800, background: "#fff", layers: [
      { id: "l1", type: "text", name: "文案", src: null, content: name, x: 0, y: 0,
        width: 100, height: 30, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal" },
    ] }],
  };
}

const TPLS: TrueTemplate[] = [
  ...["1", "2", "3", "4", "5", "6"].map((n) => tpl(`ad-${n}`, `广告${n}`, "广告banner")),
  ...["1", "2", "3"].map((n) => tpl(`car-${n}`, `车图${n}`, "直通车图")),
];

describe("RealTemplateGallery 真模板库", () => {
  it("@s1 首页按分类分组，每类只显示 4 个", () => {
    render(<RealTemplateGallery templates={TPLS} onPick={vi.fn()} />);
    expect(screen.getByText("广告banner")).toBeTruthy();
    expect(screen.getByText("直通车图")).toBeTruthy();
    expect(screen.getByTestId("ed-real-tpl-ad-1")).toBeTruthy();
    expect(screen.getByTestId("ed-real-tpl-ad-4")).toBeTruthy();
    expect(screen.queryByTestId("ed-real-tpl-ad-5")).toBeNull(); // 第 5 个不显示
    expect(screen.getByTestId("ed-real-tpl-car-3")).toBeTruthy(); // 不足 4 个的全显示
  });

  it("@s2 点击分类箭头进入该分类，显示全部模板", () => {
    render(<RealTemplateGallery templates={TPLS} onPick={vi.fn()} />);
    fireEvent.click(screen.getByTestId("ed-real-tpl-more-广告banner"));
    expect(screen.getByTestId("ed-real-tpl-ad-5")).toBeTruthy();
    expect(screen.getByTestId("ed-real-tpl-ad-6")).toBeTruthy();
    // 详情页只显示该分类，不含其它分类
    expect(screen.queryByTestId("ed-real-tpl-car-1")).toBeNull();
    expect(screen.queryByText("直通车图")).toBeNull();
  });

  it("@s3 详情页返回回到分类首页", () => {
    render(<RealTemplateGallery templates={TPLS} onPick={vi.fn()} />);
    fireEvent.click(screen.getByTestId("ed-real-tpl-more-广告banner"));
    expect(screen.queryByTestId("ed-real-tpl-car-1")).toBeNull();
    fireEvent.click(screen.getByTestId("ed-real-tpl-back"));
    expect(screen.getByTestId("ed-real-tpl-car-1")).toBeTruthy();
    expect(screen.queryByTestId("ed-real-tpl-ad-5")).toBeNull();
  });

  it("@s4 点击卡片调用 onPick 套用整页", () => {
    const onPick = vi.fn();
    render(<RealTemplateGallery templates={TPLS} onPick={onPick} />);
    fireEvent.click(screen.getByTestId("ed-real-tpl-ad-1"));
    expect(onPick).toHaveBeenCalledWith("ad-1");
  });

  it("@s5 搜索按名称过滤（跨分类）", () => {
    render(<RealTemplateGallery templates={TPLS} onPick={vi.fn()} />);
    fireEvent.change(screen.getByTestId("ed-real-tpl-search"), { target: { value: "车图" } });
    expect(screen.getByTestId("ed-real-tpl-car-1")).toBeTruthy();
    expect(screen.queryByTestId("ed-real-tpl-ad-1")).toBeNull();
  });

  it("@b1 空列表显示占位", () => {
    render(<RealTemplateGallery templates={[]} onPick={vi.fn()} />);
    expect(screen.getByTestId("ed-real-tpl-empty")).toBeTruthy();
  });
});
