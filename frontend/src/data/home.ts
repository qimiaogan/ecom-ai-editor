export type Campaign = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  cover: string;
  category: string;
};

export type ToolGroup = {
  title: string;
  tools: Array<{ label: string; tool: string; prompt: string }>;
};

export type HomeTemplate = {
  id: string;
  title: string;
  category: string;
  cover: string;      // 大图：工作台模板参考层点击后才加载
  thumb: string;      // 516px webp 缩略图：首页网格加载
  prompt: string;
  ratio: string;
  tag: string;
};

export const CATEGORIES = ["全部", "商品主图", "营销广告", "营销素材", "活动运营", "美妆", "品牌", "直播封面图"];

export const CAMPAIGNS: Campaign[] = [
  { id: "new-year", title: "年货节", subtitle: "年味礼盒 · 新春上新", status: "进行中", cover: "/templates-real/new-year-gift.png", category: "活动运营" },
  { id: "winter", title: "冬季营销", subtitle: "暖冬呵护 · 质感陈列", status: "进行中", cover: "/templates-real/winter-skincare.png", category: "营销广告" },
  { id: "seeding", title: "内容种草", subtitle: "生活场景 · 真实分享", status: "进行中", cover: "/templates-real/beauty-flatlay.png", category: "营销素材" },
  { id: "clearance", title: "年底清仓", subtitle: "年终钜惠 · 限时促销", status: "进行中", cover: "/templates-real/year-end-clearance.png", category: "活动运营" },
];

export const TOOL_GROUPS: ToolGroup[] = [
  {
    title: "图片处理",
    tools: [
      { label: "一键抠图", tool: "matting", prompt: "把主体从背景中精准抠出，保留发丝与商品边缘细节" },
      { label: "局部改色", tool: "recolor", prompt: "只改变画面中指定区域的颜色，保持其他像素不变" },
      { label: "去杂物", tool: "remove_object", prompt: "移除画面中的杂物，并自然补全背景" },
      { label: "AI 超分", tool: "upscale_pro", prompt: "放大商品图并增强细节，适合主图与详情图" },
    ],
  },
  {
    title: "主图工具",
    tools: [
      { label: "换背景", tool: "background_replace", prompt: "为商品换上干净的专业电商背景" },
      { label: "批量白底图", tool: "batch_white", prompt: "批量生成标准白底商品图，主体边缘干净" },
      { label: "批量套版", tool: "batch_template", prompt: "按同一模板批量生成多张商品主图" },
      { label: "多尺寸导出", tool: "multi_size", prompt: "导出 1:1、4:5、9:16 多尺寸电商物料" },
    ],
  },
  {
    title: "广告图工具",
    tools: [
      { label: "扩图", tool: "outpaint", prompt: "沿画面边缘自然扩展，生成适合广告投放的场景" },
      { label: "尺寸裁剪", tool: "crop", prompt: "按投放尺寸智能裁剪，主体保持在安全区" },
      { label: "图层拆分", tool: "layer_split", prompt: "把主体和背景拆成独立图层，便于二次编辑" },
      { label: "智能调色", tool: "color_adjust", prompt: "统一广告图色调，提升商品质感与画面层次" },
    ],
  },
];

export const HOME_TEMPLATES: HomeTemplate[] = [
  { id: "new-year-gift", title: "年货节礼盒主图", category: "活动运营", cover: "/templates-real/new-year-gift.png", thumb: "/templates-real/thumbs/new-year-gift.webp", prompt: "把礼盒放在红色丝绸与金色节庆装饰中，温暖的春节氛围，写实电商主图", ratio: "1:1", tag: "年货节" },
  { id: "winter-skincare", title: "冬季护肤场景", category: "营销广告", cover: "/templates-real/winter-skincare.png", thumb: "/templates-real/thumbs/winter-skincare.webp", prompt: "冬季护肤套装置于冰蓝色背景，柔和光线与水珠细节，高级感商品广告", ratio: "1:1", tag: "冬季营销" },
  { id: "beauty-flatlay", title: "美妆种草平铺", category: "美妆", cover: "/templates-real/beauty-flatlay.png", thumb: "/templates-real/thumbs/beauty-flatlay.webp", prompt: "粉色系美妆产品平铺，搭配鲜花与柔和阴影，生活方式种草图", ratio: "1:1", tag: "内容种草" },
  { id: "year-end-clearance", title: "年底清仓数码", category: "活动运营", cover: "/templates-real/year-end-clearance.png", thumb: "/templates-real/thumbs/year-end-clearance.webp", prompt: "数码产品与橙色促销元素组合，明亮的年底清仓活动氛围", ratio: "1:1", tag: "促销" },
  { id: "serum-blush", title: "精华美妆静物", category: "品牌", cover: "/templates-real/serum-blush.png", thumb: "/templates-real/thumbs/serum-blush.webp", prompt: "极简高端精华瓶静物，柔和粉色背景与细腻阴影，品牌主视觉", ratio: "1:1", tag: "品牌" },
  { id: "headphones-mint", title: "薄荷绿耳机", category: "商品主图", cover: "/templates-real/headphones-mint.png", thumb: "/templates-real/thumbs/headphones-mint.webp", prompt: "无线耳机悬浮在薄荷绿几何场景中，干净的商品主图构图", ratio: "1:1", tag: "耳机" },
  { id: "running-shoes", title: "运动鞋场景", category: "商品主图", cover: "/templates-real/running-shoes.png", thumb: "/templates-real/thumbs/running-shoes.webp", prompt: "运动鞋置于明亮跑道上，暖黄色活力配色，动态商品摄影", ratio: "1:1", tag: "运动" },
  { id: "home-decor", title: "家居装饰组合", category: "营销素材", cover: "/templates-real/home-decor.png", thumb: "/templates-real/thumbs/home-decor.webp", prompt: "陶艺花瓶与绿植组成温暖家居场景，自然采光，生活方式素材", ratio: "1:1", tag: "家居" },
  { id: "pet-care", title: "宠物用品", category: "营销广告", cover: "/templates-real/pet-care.png", thumb: "/templates-real/thumbs/pet-care.webp", prompt: "宠物护理用品与可爱宠物元素，清新绿色背景，电商广告图", ratio: "1:1", tag: "宠物" },
  { id: "digital-camera", title: "数码相机主图", category: "商品主图", cover: "/templates-real/digital-camera.png", thumb: "/templates-real/thumbs/digital-camera.webp", prompt: "复古数码相机在浅紫色背景上，干净的高级商品棚拍", ratio: "1:1", tag: "数码" },
  { id: "fashion-coat", title: "服饰陈列", category: "直播封面图", cover: "/templates-real/fashion-coat.png", thumb: "/templates-real/thumbs/fashion-coat.webp", prompt: "米色风衣挂在极简衣架上，暖色背景，适合直播封面的服饰陈列", ratio: "1:1", tag: "服饰" },
  { id: "food-coffee", title: "食品咖啡场景", category: "直播封面图", cover: "/templates-real/food-coffee.png", thumb: "/templates-real/thumbs/food-coffee.webp", prompt: "咖啡杯与烘焙点心摆在木质台面，暖色生活场景，食品直播封面", ratio: "1:1", tag: "食品" },
];

export function templateSearchText(t: HomeTemplate): string {
  return `${t.title} ${t.category} ${t.tag} ${t.prompt}`;
}
