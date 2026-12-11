import type { TrueLayer } from "../api/client";

/** 图层属性：与右键菜单「修改图层属性」及后端 LayerIn.role 白名单一致。 */
export const LAYER_ROLES = ["商品", "图片", "文字", "背景", "LOGO", "参与智能配色"] as const;
export type LayerRole = (typeof LAYER_ROLES)[number];

export function inferLayerRole(name: string | null | undefined, type: TrueLayer["type"]): LayerRole {
  const n = name || "";
  if (type === "text" || ["文案", "文字", "标题", "说明", "价格"].some((k) => n.includes(k))) return "文字";
  if (["商品", "产品", "主图"].some((k) => n.includes(k))) return "商品";
  if (["背景", "白底", "画面", "底图"].some((k) => n.includes(k))) return "背景";
  if (n.toUpperCase().includes("LOGO") || ["标志", "品牌"].some((k) => n.includes(k))) return "LOGO";
  if (n.includes("配色")) return "参与智能配色";
  return "图片";
}

export function getLayerRole(layer: Pick<TrueLayer, "role" | "name" | "type">): LayerRole {
  return layer.role && (LAYER_ROLES as readonly string[]).includes(layer.role)
    ? layer.role
    : inferLayerRole(layer.name, layer.type);
}

/** 图层行显示名 = 属性 + 同属性内的层序（参照羚珑「商品1/图片3/背景1」）。 */
export function layerDisplayName(layer: TrueLayer, layers: TrueLayer[]): string {
  const role = getLayerRole(layer);
  const ordered = [...layers].sort((a, b) => b.z - a.z);
  const sameRole = ordered.filter((l) => getLayerRole(l) === role);
  return `${role}${sameRole.findIndex((l) => l.id === layer.id) + 1}`;
}
