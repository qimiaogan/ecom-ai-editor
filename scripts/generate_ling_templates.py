"""生成可导入 RetouchBench 的分层模板数据（词表对齐 ling.jd.com/zones/LING_IMAGE/image）。

数据来源与边界：
- 公开列表页需要登录，脚本只抓公开 NEOS 配置中的热词（模板分类入口）；
- 筛选维度词表取自参考站页面（用户截图），按「每个取值至少 2 条模板」铺数据；
- 节日类模板的标题/副标题必须带该节日词（用户要求：选 618 就看到 618 的模板）。
- 要抓参考站的**真实**模板，用 crawl_ling_templates.py（需要登录态 Cookie）：
  python scripts/crawl_ling_templates.py --cookie-file cookies.txt --sync-db

用法：
    python scripts/generate_ling_templates.py --offline            # 生成 JSON 载荷
    python scripts/generate_ling_templates.py --offline --check    # 校验一致性
    python scripts/generate_ling_templates.py --offline --sync-db  # 按导入语义写库
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NEOS_URL = "https://services.jd.com/neos/data?env=prod&id=ling_v8_platform_hot_keywords"
DEFAULT_OUT = ROOT / "backend/data/ling_templates.json"
BASE_URL = "https://ling.jd.com/zones/LING_IMAGE/image"

FALLBACK_HOT_KEYWORDS = [
    {"name": "广告banner", "link": BASE_URL + "?top=1549220418304831489"},
    {"name": "营销海报", "link": BASE_URL + "?top=1549220479315177473"},
    {"name": "战报", "link": BASE_URL + "?top=1549220532947746818"},
    {"name": "胶囊banner", "link": BASE_URL + "?top=1548983544575758337"},
    {"name": "商品卡片", "link": BASE_URL + "?top=1551479208785940481"},
    {"name": "楼层tab", "link": BASE_URL + "?top=1427559139725168642"},
    {"name": "直播封面", "link": BASE_URL + "?top=1427559138882113537"},
    {"name": "直播上下贴片", "link": BASE_URL + "?top=1549217868310974465&tags=1427559140568223746"},
    {"name": "直播福利挂件", "link": BASE_URL + "?top=1549217868310974465&tags=1461577234667991042"},
    {"name": "直播宣传图", "link": BASE_URL + "?top=1427559139217657858"},
    {"name": "直播背景", "link": BASE_URL + "?top=1549217868310974465&layout=VERTICAL&tags=1514535856904654850"},
]

# ---------------------------------------------------------------- 词表（对齐参考站筛选行）
CATEGORIES = [
    "商品主图", "营销海报", "广告banner", "直播主图", "商品卡片", "商品详情", "店铺广告",
    "京东APP会场", "楼层tab", "胶囊banner", "战报", "直播封面图", "直播轮播图", "直播宣传图",
    "优惠券", "标签导航栏", "自媒体运营", "直通车图",
]
INDUSTRIES = [
    "食品饮料", "生鲜", "数码电器", "餐饮个护", "潮流饰品", "服饰箱包", "医药保健", "母婴亲子",
    "家具/家装建材", "生活服务", "图书文教", "珠宝配饰", "户外运动", "家居/家居日用",
    "农资园艺", "工业品", "汽车用品", "宠物",
]
PROMOTIONS = [
    "上新", "买一送一", "五折", "卖点", "新品", "满减", "直降", "福利", "种草", "秒杀",
    "预售", "清仓", "包邮", "试用装", "聚划算", "回购",
]
STYLES = [
    "会场", "促销", "功效", "场景", "导航", "投放", "数据", "极简", "生活", "直播",
    "简约", "营销", "详情",
]
COLORS = ["橙色", "米色", "粉色", "紫色", "红色", "绿色", "蓝色", "黄色"]
LAYOUTS = {"横版": "16:9", "方形": "1:1", "竖版": "9:16"}

# 节日主题（festival, theme, subtitle, price, cta, promotion, color, style, cover, badge）
FESTIVAL_THEMES = [
    ("618", "大促", "跨店满减 · 上不封顶", "5折起", "立即抢购", "满减", "红色", "促销",
     "/templates-real/running-shoes.png", "/template-layers/red-badge.png"),
    ("双11", "狂欢", "预售付定金 膨胀3倍", "¥199", "抢先囤货", "预售", "红色", "会场",
     "/templates-real/new-year-gift.png", "/template-layers/red-badge.png"),
    ("年货节", "年货", "精选礼盒 顺丰包邮", "满199减120", "抢先囤年货", "满减", "红色", "促销",
     "/templates-real/year-end-clearance.png", "/template-layers/red-badge.png"),
    ("元旦节", "元旦", "前50名下单立减200", "5折", "Happy New Year", "五折", "红色", "促销",
     "/templates-real/new-year-gift.png", "/template-layers/red-badge.png"),
    ("春节", "新年", "回家好礼 全国包邮", "¥88", "新年下单", "包邮", "红色", "生活",
     "/templates-real/new-year-gift.png", "/template-layers/red-badge.png"),
    ("女神节", "宠粉", "满300减50 专享礼遇", "3.8折", "为她下单", "直降", "粉色", "营销",
     "/templates-real/beauty-flatlay.png", "/template-layers/red-badge.png"),
    ("3.8节", "女王", "满赠活动 赠限定周边", "买1送1", "限时抢购", "买一送一", "紫色", "营销",
     "/templates-real/serum-blush.png", "/template-layers/red-badge.png"),
    ("520告白日", "告白", "礼盒定制 5折", "¥1314", "送 TA 一份礼", "直降", "粉色", "生活",
     "/templates-real/beauty-flatlay.png", "/template-layers/red-badge.png"),
    ("七夕", "心动", "当天下单赠限定礼盒", "¥520", "心动下单", "福利", "紫色", "生活",
     "/templates-real/serum-blush.png", "/template-layers/red-badge.png"),
    ("中秋节", "团圆", "月饼礼盒 买一送一", "¥199", "团圆送礼", "买一送一", "橙色", "生活",
     "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    ("端午节", "粽香", "粽香礼盒 全国包邮", "¥69", "尝鲜下单", "包邮", "绿色", "生活",
     "/templates-real/food-coffee.png", "/template-layers/blue-badge.png"),
    ("国庆节", "长假", "七天无理由 退货包运费", "直降300", "国庆囤货", "直降", "红色", "促销",
     "/templates-real/digital-camera.png", "/template-layers/red-badge.png"),
    ("儿童节", "童乐", "玩具5折 送成长礼", "5折起", "陪 TA 玩", "五折", "黄色", "场景",
     "/templates-real/home-decor.png", "/template-layers/blue-badge.png"),
    ("开学季", "装备", "文具上新 套装9折", "9折", "开学装备", "上新", "蓝色", "导航",
     "/templates-real/fashion-coat.png", "/template-layers/blue-badge.png"),
    ("双旦节", "双节", "圣诞元旦 双节同庆", "满300减50", "双节同庆", "满减", "绿色", "会场",
     "/templates-real/fashion-coat.png", "/template-layers/red-badge.png"),
    ("12.12", "爆发", "返券再叠加 爆款5折", "全场5折", "囤货下单", "聚划算", "红色", "促销",
     "/templates-real/new-year-gift.png", "/template-layers/red-badge.png"),
    ("万圣节", "派对", "派对礼盒 限时福利", "¥99", "南瓜礼盒", "福利", "橙色", "场景",
     "/templates-real/pet-care.png", "/template-layers/blue-badge.png"),
    ("感恩节", "回馈", "老客专享 叠加满减", "满199减120", "感恩回馈", "满减", "橙色", "营销",
     "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    ("腊八节", "暖冬", "暖冬粥品 5折尝鲜", "5折尝鲜", "暖冬下单", "五折", "米色", "生活",
     "/templates-real/food-coffee.png", "/template-layers/blue-badge.png"),
    ("品牌购物节", "品牌", "新品首发 限时上新", "¥499", "品牌上新", "上新", "紫色", "投放",
     "/templates-real/winter-skincare.png", "/template-layers/blue-badge.png"),
    ("517吃货节", "吃货", "零食半价 全国包邮", "¥39.9", "吃货下单", "包邮", "橙色", "促销",
     "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    ("518品牌促销", "品牌日", "新品首发 限量", "¥299", "品牌日下单", "新品", "粉色", "极简",
     "/templates-real/serum-blush.png", "/template-layers/blue-badge.png"),
    ("清仓节", "清仓", "断码清仓 3折起", "3折起", "清仓抢", "清仓", "米色", "极简",
     "/templates-real/home-decor.png", "/template-layers/red-badge.png"),
    ("超低福利", "福利", "1元起 限量秒杀", "¥9.9", "领福利", "福利", "绿色", "营销",
     "/templates-real/pet-care.png", "/template-layers/blue-badge.png"),
    ("热点购物季", "爆款", "爆款榜 限时秒杀", "秒单价¥9", "抢爆款", "秒杀", "红色", "数据",
     "/templates-real/digital-camera.png", "/template-layers/red-badge.png"),
    ("夏季促销", "清凉", "清凉好物 直降100", "直降100", "清凉下单", "直降", "蓝色", "促销",
     "/templates-real/headphones-mint.png", "/template-layers/blue-badge.png"),
    ("出游季", "出游", "户外装备 全国包邮", "¥199", "出游装备", "包邮", "绿色", "场景",
     "/templates-real/running-shoes.png", "/template-layers/blue-badge.png"),
]

# 日常分类模板：(title, subtitle, price, cta, industry, promotion, style, color, layout, cover, badge)
CATEGORY_VISUALS = {
    "商品主图": ("新品上市", "品质好物 · 限时上新", "¥999", "立即抢购", "数码电器", "上新", "极简", "蓝色", "方形", "/templates-real/headphones-mint.png", "/template-layers/blue-badge.png"),
    "营销海报": ("爆款限时购", "上新首发 · 数量有限", "¥99.9", "限时抢", "餐饮个护", "买一送一", "促销", "紫色", "竖版", "/templates-real/winter-skincare.png", "/template-layers/red-badge.png"),
    "广告banner": ("品牌广告位", "多场景投放 · 转化更高", "¥199", "立即投放", "数码电器", "投放", "投放", "蓝色", "横版", "/templates-real/digital-camera.png", "/template-layers/blue-badge.png"),
    "直播主图": ("直播间主图", "开播即抢 流量加持", "¥59", "马上开播", "食品饮料", "福利", "直播", "橙色", "竖版", "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    "商品卡片": ("秋季新品", "舒适版型 · 日常百搭", "¥299", "查看详情", "服饰箱包", "新品", "极简", "米色", "方形", "/templates-real/fashion-coat.png", "/template-layers/blue-badge.png"),
    "商品详情": ("核心卖点详解", "成分温和 · 质地清爽", "420ml", "了解更多", "餐饮个护", "卖点", "详情", "粉色", "竖版", "/templates-real/serum-blush.png", "/template-layers/blue-badge.png"),
    "店铺广告": ("店铺换新季", "整店焕新 流量加持", "¥888", "进店看看", "家居/家居日用", "上新", "营销", "橙色", "横版", "/templates-real/home-decor.png", "/template-layers/red-badge.png"),
    "京东APP会场": ("APP专属会场", "打开APP领大额券", "¥299", "去APP领取", "生活服务", "福利", "会场", "橙色", "竖版", "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    "楼层tab": ("焕新会场导航", "逛会场领专属补贴", "满300减50", "进入会场", "家具/家装建材", "满减", "导航", "绿色", "横版", "/templates-real/home-decor.png", "/template-layers/blue-badge.png"),
    "胶囊banner": ("领券半价购", "券后到手价更低", "¥199", "先领券", "母婴亲子", "包邮", "简约", "粉色", "横版", "/templates-real/beauty-flatlay.png", "/template-layers/blue-badge.png"),
    "战报": ("爆单战报", "24小时热销 10000+", "TOP 1", "再接再厉", "数码电器", "回购", "数据", "蓝色", "方形", "/templates-real/digital-camera.png", "/template-layers/blue-badge.png"),
    "直播封面图": ("直播间封面", "整点秒杀 · 限量抢", "¥59", "马上进入", "食品饮料", "秒杀", "直播", "红色", "竖版", "/templates-real/food-coffee.png", "/template-layers/red-badge.png"),
    "直播轮播图": ("直播轮播位", "轮播三屏 承接流量", "¥19", "点击领取", "餐饮个护", "福利", "直播", "粉色", "横版", "/templates-real/serum-blush.png", "/template-layers/blue-badge.png"),
    "直播宣传图": ("直播宣传位", "预告开播 到点提醒", "¥399", "预约直播", "户外运动", "上新", "直播", "黄色", "竖版", "/templates-real/running-shoes.png", "/template-layers/red-badge.png"),
    "优惠券": ("限时优惠券", "领券满199减120", "¥120", "立即领取", "生活服务", "包邮", "营销", "红色", "方形", "/templates-real/new-year-gift.png", "/template-layers/red-badge.png"),
    "标签导航栏": ("专题导航", "新品专区 · 直达会场", "NEW", "查看专区", "服饰箱包", "上新", "导航", "米色", "横版", "/templates-real/fashion-coat.png", "/template-layers/blue-badge.png"),
    "自媒体运营": ("好物种草", "真实体验 · 生活分享", "¥159", "看同款", "餐饮个护", "种草", "生活", "粉色", "方形", "/templates-real/beauty-flatlay.png", "/template-layers/blue-badge.png"),
    "直通车图": ("爆款直通车", "高点击率主图模板", "直降400", "立即购买", "工业品", "直降", "投放", "蓝色", "方形", "/templates-real/headphones-mint.png", "/template-layers/blue-badge.png"),
}


# 补充的日常模板：覆盖「试用装 / 回购」等促销取值。
EXTRA_DAILY = [
    ("新客试用装", "新客0元试用", "试用装 0元包邮", "¥0", "免费试用", "母婴亲子", "试用装", "极简", "粉色", "方形",
     "/templates-real/beauty-flatlay.png", "/template-layers/blue-badge.png"),
    ("回购有礼", "回购有礼", "老客回购 专享补贴", "¥15", "立即回购", "餐饮个护", "回购", "数据", "绿色", "方形",
     "/templates-real/home-decor.png", "/template-layers/blue-badge.png"),
    ("功效卖点主图", "功效实测对比", "7天见效 · 成分可查", "立省30%", "看功效报告", "医药保健", "卖点", "功效", "绿色", "方形",
     "/templates-real/serum-blush.png", "/template-layers/blue-badge.png"),
]


COVER_DIR = ROOT / "frontend/public/templates-festival"
COVER_SIZE = 720
FONT_CANDIDATES = (
    "C:/Windows/Fonts/msyhbd.ttc",
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simhei.ttf",
)
# 颜色维度取值 → 色值（封面顶部色块用）
COLOR_HEX = {
    "红色": "#f53f3f", "橙色": "#ff7d00", "粉色": "#ff6699", "紫色": "#7b61ff",
    "绿色": "#00b42a", "蓝色": "#1664ff", "黄色": "#ffc300", "米色": "#f2e6d3",
}


def cover_dir() -> Path:
    """封面输出目录；可用 RB_TEMPLATE_COVER_DIR 覆盖（测试写临时目录）。"""
    override = os.environ.get("RB_TEMPLATE_COVER_DIR")
    return Path(override) if override else COVER_DIR


def _font(size: int):
    """取系统中文字体；没有则返回 None（封面降级为纯色块，不报错）。"""
    from PIL import ImageFont

    for path in FONT_CANDIDATES:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return None


def build_cover(scene_src: str, festival: str, headline: str, subline: str,
                color: str, slug: str) -> str:
    """生成带节日字样的封面（列表页也能一眼看出是 618 / 双11）。"""
    from PIL import Image, ImageDraw

    source = ROOT / "frontend/public" / scene_src.lstrip("/")
    if not source.exists():
        return scene_src
    out_dir = cover_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    out_name = f"fest-{slug}.webp"
    out_path = out_dir / out_name
    base = Image.open(source).convert("RGB").resize((COVER_SIZE, COVER_SIZE), Image.LANCZOS)
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    rgb = COLOR_HEX.get(color, "#f53f3f")
    rgb = tuple(int(rgb[i:i + 2], 16) for i in (1, 3, 5))
    band = int(COVER_SIZE * 0.14)
    draw.rectangle((0, 0, COVER_SIZE, band), fill=(*rgb, 210))
    draw.rectangle((0, int(COVER_SIZE * 0.77), COVER_SIZE, COVER_SIZE), fill=(0, 0, 0, 125))
    big = _font(64)
    small = _font(34)
    if big is not None:
        draw.text((int(COVER_SIZE * 0.045), int(COVER_SIZE * 0.02)), festival, font=big,
                  fill=(255, 255, 255, 255))
    if small is not None:
        draw.text((int(COVER_SIZE * 0.045), int(COVER_SIZE * 0.80)), headline[:18], font=small,
                  fill=(255, 255, 255, 255))
        draw.text((int(COVER_SIZE * 0.045), int(COVER_SIZE * 0.885)), subline[:20], font=small,
                  fill=(255, 235, 235, 255))
    Image.alpha_composite(base.convert("RGBA"), overlay).convert("RGB").save(
        out_path, "WEBP", quality=82)
    return f"/templates-festival/{out_name}"


def fetch_hot_keywords(url: str = NEOS_URL, timeout: float = 8.0) -> list[dict]:
    """读取公开 NEOS 配置中的搜索热词。"""
    with urllib.request.urlopen(url, timeout=timeout) as response:
        payload = json.load(response)
    keywords = payload.get("data", {}).get("data", {}).get("keywords")
    if not isinstance(keywords, list):
        raise ValueError("热词配置缺少 data.data.keywords")
    return [
        {"name": str(item["name"]), "link": str(item["link"])}
        for item in keywords if item.get("name") and item.get("link")
    ]


def _stable_id(name: str) -> str:
    return "ling-" + uuid.uuid5(uuid.NAMESPACE_DNS, f"ling-template:{name}").hex[:12]


def _layers(preset: dict) -> list[dict]:
    """图层结构：背景图 + 氛围光 + 促销徽章 + 5 个文字层。

    约束（回归锁）：装饰图片不得压住左下角价格文字；不再叠通用商品图，避免与背景商品错配。
    """
    return [
        {"type": "image", "name": "背景场景", "src": preset["cover"],
         "x": 0, "y": 0, "width": 1080, "height": 1080, "z": 0},
        {"type": "image", "name": "氛围光", "src": "/template-layers/glow-warm.png",
         "x": -60, "y": -60, "width": 760, "height": 760, "z": 1, "opacity": 0.45},
        {"type": "image", "name": "促销徽章", "src": preset["badge"],
         "x": 760, "y": 740, "width": 260, "height": 260, "z": 2},
        {"type": "text", "name": "品牌", "content": "YOUR LOGO",
         "x": 60, "y": 40, "width": 260, "height": 40, "z": 3,
         "font_family": "Arial", "font_size": 28, "font_weight": "bold",
         "color": "#1d2129", "align": "left"},
        {"type": "text", "name": "主标题", "content": preset["title"],
         "x": 60, "y": 130, "width": 660, "height": 100, "z": 4,
         "font_family": "Arial", "font_size": 72, "font_weight": "bold",
         "color": "#f53f3f", "align": "left"},
        {"type": "text", "name": "卖点", "content": preset["subtitle"],
         "x": 60, "y": 260, "width": 620, "height": 60, "z": 5,
         "font_family": "Arial", "font_size": 36, "font_weight": "normal",
         "color": "#1d2129", "align": "left"},
        {"type": "text", "name": "价格", "content": preset["price"],
         "x": 60, "y": 700, "width": 500, "height": 120, "z": 6,
         "font_family": "Arial", "font_size": 96, "font_weight": "bold",
         "color": "#f53f3f", "align": "left"},
        {"type": "text", "name": "行动按钮", "content": preset["cta"],
         "x": 60, "y": 880, "width": 420, "height": 60, "z": 7,
         "font_family": "Arial", "font_size": 32, "font_weight": "bold",
         "color": "#1664ff", "align": "left"},
    ]


def _template(name: str, category: str, industry: str, festival: str, promotion: str,
              style: str, color: str, layout: str, title: str, subtitle: str, price: str,
              cta: str, cover: str, badge: str, source: str, source_url: str,
              background: str | None = None) -> dict:
    """cover = 列表页封面（可带节日角标）；background = 画布背景图（干净场景图）。"""
    layers = _layers({"cover": background or cover, "badge": badge, "title": title,
                       "subtitle": subtitle, "price": price, "cta": cta})
    return {
        "id": _stable_id(name),
        "name": name,
        "keyword": name,
        "source": source,
        "source_url": source_url,
        "category": category,
        "industry": industry,
        "festival": festival,
        "promotion": promotion,
        "style": style,
        "color": color,
        "layout": layout,
        "ratio": LAYOUTS[layout],
        "cover": cover,
        "layers": layers,
        "pages": [{"id": f"page-{name}", "name": name, "width": 1080, "height": 1080,
                   "background": "#ffffff", "layers": layers}],
    }


def build_templates(keywords: list[dict], with_covers: bool = False) -> dict:
    """生成模板数据集：节日模板（每节日 ≥2 条，文案必带节日词）+ 分类模板 + 热词入口。

    with_covers=True 时额外生成带节日字样的封面 WebP（列表页可见）。
    """
    templates: list[dict] = []
    seen: set[str] = set()

    def _push(tpl: dict) -> None:
        if tpl["name"] in seen:
            return
        seen.add(tpl["name"])
        templates.append(tpl)

    # 1) 节日模板：覆盖参考站节日词表，每个节日 2 条（主图 + 海报）。
    for index, (festival, theme, subtitle, price, cta, promotion, color, style,
                cover, badge) in enumerate(FESTIVAL_THEMES):
        industry_a = INDUSTRIES[index % len(INDUSTRIES)]
        industry_b = INDUSTRIES[(index + 7) % len(INDUSTRIES)]
        variants = (
            ("主图", "方形", industry_a, style, promotion, color),
            ("海报", "竖版", industry_b, "营销" if style != "营销" else "促销",
             "满减", COLORS[(index + 3) % len(COLORS)]),
        )
        for suffix, layout, industry, v_style, v_promotion, v_color in variants:
            name = f"{festival}{theme}{suffix}"
            headline = f"{festival} {theme}特惠"
            subline = f"{festival} {subtitle}"
            scene = cover
            cover_path = scene
            if with_covers:
                cover_path = build_cover(
                    scene_src=scene, festival=festival, headline=headline,
                    subline=subline, color=color,
                    slug=uuid.uuid5(uuid.NAMESPACE_DNS, name).hex[:10],
                )
            _push(_template(
                name=name,
                category="营销海报" if suffix == "海报" else "商品主图",
                industry=industry, festival=festival, promotion=v_promotion, style=v_style,
                color=v_color, layout=layout,
                title=headline,
                subtitle=subline,
                price=price, cta=cta, cover=cover_path, badge=badge,
                source="reference-screenshot", source_url=BASE_URL,
                background=scene,
            ))

    # 2) 公开热词入口（保留真实来源链接，优先于同名分类模板）。
    for keyword in keywords:
        category = keyword["name"]
        visual = CATEGORY_VISUALS.get(category)
        if visual is None:
            continue
        title, subtitle, price, cta, industry, promotion, style, color, layout, cover, badge = visual
        _push(_template(
            name=category, category=category, industry=industry, festival="日常",
            promotion=promotion, style=style, color=color, layout=layout,
            title=title, subtitle=subtitle, price=price, cta=cta,
            cover=cover, badge=badge,
            source="public-config", source_url=keyword["link"],
        ))

    # 3) 分类模板（日常）。
    for category in CATEGORIES:
        title, subtitle, price, cta, industry, promotion, style, color, layout, cover, badge = (
            CATEGORY_VISUALS[category]
        )
        _push(_template(
            name=category, category=category, industry=industry, festival="日常",
            promotion=promotion, style=style, color=color, layout=layout,
            title=title, subtitle=subtitle, price=price, cta=cta,
            cover=cover, badge=badge,
            source="reference-screenshot", source_url=BASE_URL,
        ))

    # 4) 补充日常模板（覆盖试用装/回购等促销取值）。
    for (name, title, subtitle, price, cta, industry, promotion, style, color, layout,
         cover, badge) in EXTRA_DAILY:
        _push(_template(
            name=name, category="商品主图", industry=industry, festival="日常",
            promotion=promotion, style=style, color=color, layout=layout,
            title=title, subtitle=subtitle, price=price, cta=cta,
            cover=cover, badge=badge,
            source="reference-screenshot", source_url=BASE_URL,
        ))

    return {
        "source": "ling-image-public-config+reference-screenshot",
        "reference_url": BASE_URL,
        "vocabulary": {
            "category": CATEGORIES,
            "industry": INDUSTRIES,
            "festival": [f[0] for f in FESTIVAL_THEMES],
            "promotion": PROMOTIONS,
            "style": STYLES,
            "color": COLORS,
            "layout": list(LAYOUTS),
        },
        "templates": templates,
    }


def render(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def sync_database() -> int:
    """把生成结果按导入语义覆盖进数据库（模板运行时以数据库为准）。

    注意：后端配置读取的是 backend/.env（相对后端目录），必须在 backend 目录内执行，
    否则会落到仓库根目录的临时 SQLite 上。
    """
    backend_dir = ROOT / "backend"
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))
    cwd = Path.cwd()
    os.chdir(backend_dir)
    try:
        from app.core import db  # noqa: PLC0415  运行期导入，避免脚本依赖后端环境
        from app.core.true_layers import seed_templates

        db.init_db()
        return seed_templates(overwrite=True)
    finally:
        os.chdir(cwd)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="使用内置热词快照，不联网")
    parser.add_argument("--config-url", default=NEOS_URL, help="公开热词配置地址")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="输出 JSON 路径")
    parser.add_argument("--check", action="store_true", help="只校验输出文件是否与生成结果一致")
    parser.add_argument("--sync-db", action="store_true", help="把生成结果覆盖导入数据库")
    args = parser.parse_args(argv)

    if args.offline:
        keywords = FALLBACK_HOT_KEYWORDS
    else:
        try:
            keywords = fetch_hot_keywords(args.config_url)
        except Exception as exc:  # 网络不可用时仍产出可复现数据
            print(f"公开配置抓取失败，使用内置快照：{exc}", file=sys.stderr)
            keywords = FALLBACK_HOT_KEYWORDS

    payload = build_templates(keywords, with_covers=True)
    text = render(payload)
    if args.sync_db:
        count = sync_database()
        print(f"已按导入语义覆盖数据库模板：{count} 条")
        return 0
    if args.check:
        if not args.out.exists():
            print(f"模板数据文件不存在：{args.out}", file=sys.stderr)
            return 1
        if args.out.read_text(encoding="utf-8") != text:
            print(f"模板数据不一致：{args.out}", file=sys.stderr)
            return 2
        print(f"模板数据一致：{len(payload['templates'])} 条")
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8")
    print(f"生成 {len(payload['templates'])} 条模板 → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
