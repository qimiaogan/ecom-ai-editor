export type TextStylePreset = {
  font_family?: string;
  font_size?: number;
  font_weight?: "normal" | "bold";
  font_style?: "normal" | "italic";
  text_decoration?: "none" | "underline";
  color?: string;
  align?: "left" | "center" | "right" | "justify";
  // 增强文字属性（对齐参照图的工具栏）
  valign?: "top" | "middle" | "bottom";
  direction?: "horizontal" | "vertical";
  letter_spacing?: number;
  line_height?: number;
  opacity?: number;
  flip_h?: boolean;
  flip_v?: boolean;
  locked?: boolean;
  effect?: "none" | "underline-wave" | "highlight";
};

export type TextMaterial = {
  id: string;
  name: string;
  content: string;
  group: string;
  style: TextStylePreset;
};

export const TEXT_QUICK_STYLES: { id: string; label: string; style: TextStylePreset }[] = [
  { id: "h1", label: "标题", style: { font_size: 96, font_weight: "bold", color: "#1d2129" } },
  { id: "h2", label: "副标题", style: { font_size: 64, font_weight: "bold", color: "#4e5969" } },
  { id: "body", label: "正文", style: { font_size: 40, font_weight: "normal", color: "#4e5969" } },
  { id: "warp", label: "变形文字", style: { font_size: 72, font_weight: "bold", font_style: "italic", color: "#1664ff" } },
];

export const TEXT_MATERIALS: TextMaterial[] = [
  { id: "basic-gradient", name: "渐变文字", content: "输入文字", group: "基础文字",
    style: { font_size: 64, font_weight: "bold", color: "#86909c" } },
  { id: "basic-blue", name: "品牌蓝", content: "输入文字", group: "基础文字",
    style: { font_size: 68, font_weight: "bold", color: "#1664ff" } },
  { id: "basic-orange", name: "促销橙", content: "输入文字", group: "基础文字",
    style: { font_size: 68, font_weight: "bold", color: "#f53f3f" } },
  { id: "hero-sale", name: "爆款简洁纸品", content: "爆款简洁纸品", group: "标题文案",
    style: { font_size: 76, font_weight: "bold", color: "#f53f3f", text_decoration: "underline", align: "center" } },
  { id: "hero-countdown", name: "月狂欢倒计时", content: "月狂欢倒计时", group: "标题文案",
    style: { font_size: 72, font_weight: "bold", color: "#1d2129", align: "center" } },
  { id: "slogan-real", name: "真省", content: "真省", group: "促销标语",
    style: { font_size: 120, font_weight: "bold", font_style: "italic", color: "#f7ba1e" } },
  { id: "slogan-burst", name: "爆款", content: "NEW YEAR 爆款", group: "促销标语",
    style: { font_size: 64, font_weight: "bold", color: "#f53f3f", align: "center" } },
  { id: "benefit-full", name: "满减利益点", content: "全场每满300减50", group: "利益点组件",
    style: { font_size: 40, font_weight: "bold", color: "#ffffff", align: "center" } },
  { id: "benefit-gift", name: "赠品利益点", content: "下单即赠精美礼品", group: "利益点组件",
    style: { font_size: 40, font_weight: "bold", color: "#ff7d00", align: "center" } },
  { id: "button-buy", name: "立即抢购", content: "立即抢购", group: "按钮组件",
    style: { font_size: 44, font_weight: "bold", color: "#ffffff", align: "center" } },
  { id: "button-more", name: "了解更多", content: "了解更多", group: "按钮组件",
    style: { font_size: 44, font_weight: "bold", color: "#1664ff", align: "center" } },
];

export const TEXT_GROUPS = ["基础文字", "标题文案", "促销标语", "利益点组件", "按钮组件"] as const;
