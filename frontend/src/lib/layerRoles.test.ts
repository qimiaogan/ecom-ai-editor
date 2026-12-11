import { describe, expect, it } from "vitest";
import { LAYER_ROLES, getLayerRole, inferLayerRole, layerDisplayName } from "./layerRoles";
import type { TrueLayer } from "../api/client";

function make(id: string, patch: Partial<TrueLayer> = {}): TrueLayer {
  return {
    id, type: "image", name: id, src: null, content: null,
    x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
    visible: true, locked: false, z: 0, blend: "normal", ...patch,
  };
}

describe("图层属性（role）", () => {
  it("@r1 属性枚举与截图一致", () => {
    expect([...LAYER_ROLES]).toEqual(["商品", "图片", "文字", "背景", "LOGO", "参与智能配色"]);
  });

  it("@r2 旧稿按名称/类型推断属性，显式属性优先", () => {
    expect(inferLayerRole("文案1", "text")).toBe("文字");
    expect(inferLayerRole("商品位", "image")).toBe("商品");
    expect(inferLayerRole("模板画面", "image")).toBe("背景");
    expect(inferLayerRole("品牌LOGO", "image")).toBe("LOGO");
    expect(inferLayerRole("智能配色层", "image")).toBe("参与智能配色");
    expect(inferLayerRole("图层9", "image")).toBe("图片");
    expect(getLayerRole(make("g", { name: "图层9", role: "LOGO" }))).toBe("LOGO");
  });

  it("@r3 图层名按属性+层内序号显示（商品1/文字1…）", () => {
    const layers = [
      make("g1", { name: "商品位", role: "商品", z: 1 }),
      make("t1", { name: "文案1", type: "text", z: 3 }),
      make("g2", { name: "产品瓶", role: "商品", z: 2 }),
    ];
    expect(layerDisplayName(layers[0], layers)).toBe("商品2");
    expect(layerDisplayName(layers[1], layers)).toBe("文字1");
    expect(layerDisplayName(layers[2], layers)).toBe("商品1");
  });
});
