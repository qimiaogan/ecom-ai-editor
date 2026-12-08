import { describe, expect, it } from "vitest";
import { CAMPAIGNS, HOME_TEMPLATES, TOOL_GROUPS, templateSearchText } from "./home";

describe("首页静态数据", () => {
  it("@d1 至少 4 张活动卡、3 组工具、12 张效果图", () => {
    expect(CAMPAIGNS.length).toBeGreaterThanOrEqual(4);
    expect(TOOL_GROUPS.length).toBe(3);
    expect(HOME_TEMPLATES.length).toBeGreaterThanOrEqual(12);
  });

  it("@d2 每张卡有分类、封面、prompt 与比例", () => {
    for (const t of HOME_TEMPLATES) {
      expect(t.category).toBeTruthy();
      expect(t.cover.startsWith("/templates-real/")).toBe(true);
      expect(t.prompt.length).toBeGreaterThan(10);
      expect(t.ratio).toBeTruthy();
    }
  });

  it("@d4 每张卡有 webp 缩略图，首页用缩略图不用大图", () => {
    for (const t of HOME_TEMPLATES) {
      expect(t.thumb).toBe(`/templates-real/thumbs/${t.id}.webp`);
      expect(t.cover.endsWith(".png")).toBe(true);
      expect(t.thumb).not.toBe(t.cover);
    }
  });

  it("@d3 搜索文本包含标题、分类和标签", () => {
    const text = templateSearchText(HOME_TEMPLATES[0]);
    expect(text).toContain(HOME_TEMPLATES[0].title);
    expect(text).toContain(HOME_TEMPLATES[0].category);
    expect(text).toContain(HOME_TEMPLATES[0].tag);
  });
});
