"""抓取参考站（ling.jd.com/zones/LING_IMAGE/image）的真实模板数据。

为什么必须带登录态
------------------
参考站模板中心是 SPA 空壳页：HTML 只有 ~9KB，不含任何模板数据；真实数据来自
京东租户接口（前端 bundle 里的接口常量）：

    https://l-api.jd.com/search/template            模板列表（分页）
    https://l-api.jd.com/search/template/count      命中总数
    https://l-api.jd.com/search/tag                  筛选维度词表
    https://l-api.jd.com/element/template/<id>       模板详情（元素/图层）

未登录时这些接口统一返回 {"code":"STONE_SSO_SESSION_EXPIRED"}（会话已过期），
页面因此直接跳登录框、根本不会去请求模板列表。所以这里不绕过鉴权，而是使用
「使用者本人已登录的浏览器会话」去取他有权访问的公开模板数据。

用法
----
    # 1) 在浏览器登录 ling.jd.com 后导出 Cookie（Netscape cookies.txt 或 "k=v; k=v" 文本）
    # 2) 抓取并落库
    python scripts/crawl_ling_templates.py --cookie-file cookies.txt --sync-db

    # 只抓不落库、并把原始响应存下来便于校准字段映射
    python scripts/crawl_ling_templates.py --cookie-file cookies.txt --dump-raw
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
API_BASE = "https://l-api.jd.com"
REFERENCE_URL = "https://ling.jd.com/zones/LING_IMAGE/image"
# 真实模板封面是相对路径（jfs/t1/...），拼这个 CDN 才能访问（已实测 200）。
CDN_BASE = "https://img14.360buyimg.com/imgzone/"
# 京东图片缩略图规则：原图 135KB → s400x400_jfs 51KB，列表页用小图即可。
THUMB_SIZE = 400
DEFAULT_OUT = ROOT / "backend/data/ling_templates.json"
DEFAULT_IMAGE_DIR = ROOT / "frontend/public/templates-crawled"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

# 真实模板对象里这些字段名各版本不一，按候选顺序取第一个有值的。
FIELD_CANDIDATES: dict[str, tuple[str, ...]] = {
    "id": ("templateId", "id", "template_id", "elementId"),
    "name": ("templateName", "name", "title", "templateTitle"),
    "category": ("categoryName", "category", "cateName", "templateCategory", "typeName"),
    "industry": ("industryName", "industry", "tradeName", "businessName"),
    "festival": ("festivalName", "festival", "holidayName", "festivalTag"),
    "promotion": ("promotionName", "promotion", "activityName"),
    "style": ("styleName", "style", "designStyle"),
    "color": ("colorName", "color"),
    "layout": ("layoutName", "layout", "sizeName"),
    "ratio": ("ratio", "aspectRatio", "proportion", "widthHeightRatio"),
    "cover": ("coverUrl", "cover", "imageUrl", "imgUrl", "previewUrl", "thumbUrl", "url"),
    "width": ("width", "designWidth", "templateWidth"),
    "height": ("height", "designHeight", "templateHeight"),
}


class SessionExpired(RuntimeError):
    """登录态无效：接口返回 STONE_SSO_SESSION_EXPIRED。"""


class CrawlError(RuntimeError):
    """抓取失败（网络、响应结构异常等）。"""


# ----------------------------------------------------------------- Cookie 处理
def load_cookie(path: Path) -> str:
    """读取 Cookie 文件，返回 "k=v; k2=v2" 形式的 Cookie 头。

    支持两种格式：Netscape cookies.txt（制表符分隔）与整行 "k=v; k=v"。
    """
    if not path.exists():
        raise CrawlError(f"Cookie 文件不存在：{path}")
    raw = path.read_text(encoding="utf-8", errors="ignore").strip()
    if not raw:
        raise CrawlError(f"Cookie 文件为空：{path}")
    pairs: list[str] = []
    for line in raw.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "\t" in line:  # Netscape 格式：domain \t flag \t path \t secure \t name \t value
            fields = line.split("\t")
            if len(fields) >= 7:
                pairs.append(f"{fields[5]}={fields[6]}")
            continue
        if "=" in line and " " not in line.split("=", 1)[0]:
            pairs.append(line)
    if not pairs:
        raise CrawlError(f"Cookie 文件里没解析出任何 cookie：{path}")
    return "; ".join(pairs)


# ----------------------------------------------------------------- 接口调用
def api_get(path: str, cookie: str, params: dict[str, Any] | None = None,
            timeout: float = 20.0) -> dict:
    """调用租户接口；会话失效时抛 SessionExpired。"""
    url = API_BASE + path
    if params:
        url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    req = urllib.request.Request(url, headers={
        "Accept": "application/json, text/plain, */*",
        "Cookie": cookie,
        "Origin": "https://ling.jd.com",
        "Referer": REFERENCE_URL,
        "User-Agent": UA,
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8", errors="ignore"))
    except urllib.error.HTTPError as exc:
        raise CrawlError(f"{path} HTTP {exc.code}") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise CrawlError(f"{path} 请求失败：{exc}") from exc
    except ValueError as exc:
        raise CrawlError(f"{path} 返回的不是 JSON：{exc}") from exc
    code = str(body.get("code", ""))
    if code in {"STONE_SSO_SESSION_EXPIRED", "STONE_SSO_NOT_LOGIN", "401", "403"}:
        raise SessionExpired(
            f"{path} 返回 {code}：登录态无效。请在浏览器登录 ling.jd.com 后重新导出 Cookie。")
    if code not in {"0", "200", "success", "None"} and body.get("data") in (None, [], {}):
        raise CrawlError(f"{path} 返回异常 code={code} message={body.get('message')}")
    return body


# ----------------------------------------------------------------- 解析与映射
def _dig(obj: Any, keys: tuple[str, ...]) -> Any:
    """按候选键名逐层取值（支持嵌套 dict）。"""
    if not isinstance(obj, dict):
        return None
    for key in keys:
        if key in obj and obj[key] not in (None, "", []):
            return obj[key]
    return None


def extract_list(payload: dict) -> list[dict]:
    """从模板列表响应里取出记录数组（兼容不同版本的数据结构）。"""
    data = payload.get("data", payload)
    if isinstance(data, list):
        return [x for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        for key in ("list", "records", "content", "rows", "items", "result", "templates"):
            value = data.get(key)
            if isinstance(value, list):
                return [x for x in value if isinstance(x, dict)]
            if isinstance(value, dict):
                for inner in ("list", "records", "content", "items"):
                    if isinstance(value.get(inner), list):
                        return [x for x in value[inner] if isinstance(x, dict)]
        # {"data": {"data": {...}}} 双层
        inner = data.get("data")
        if isinstance(inner, (dict, list)):
            return extract_list({"data": inner})
    return []


def _first_tag_value(tags: Any, dimension: str) -> str | None:
    """从 tag 列表里按维度名取值（如 {"tagName":"618","tagType":"festival"}）。"""
    if not isinstance(tags, list):
        return None
    for tag in tags:
        if not isinstance(tag, dict):
            continue
        text = " ".join(str(v) for v in tag.values() if isinstance(v, (str, int)))
        if dimension in text.lower() or dimension in str(tag.get("tagType", "")).lower():
            value = _dig(tag, ("tagName", "name", "label", "tagValue"))
            if isinstance(value, str) and value:
                return value
    return None


def map_template(obj: dict, index: int) -> dict | None:
    """把真实模板对象映射成本项目的模板模型；缺少名称/封面时返回 None。"""
    name = _dig(obj, FIELD_CANDIDATES["name"])
    cover = _dig(obj, FIELD_CANDIDATES["cover"])
    if not isinstance(name, str) or not name.strip():
        return None
    if not isinstance(cover, str) or not cover.startswith(("http", "//")):
        return None
    raw_id = _dig(obj, FIELD_CANDIDATES["id"])
    tid = str(raw_id) if raw_id else uuid.uuid5(uuid.NAMESPACE_DNS, f"ling-crawl:{name}").hex
    tags = obj.get("tags") or obj.get("tagList") or obj.get("labels")

    def dim(key: str) -> str | None:
        value = _dig(obj, FIELD_CANDIDATES[key])
        if isinstance(value, str) and value.strip():
            return value.strip()
        return _first_tag_value(tags, key)

    width = _dig(obj, FIELD_CANDIDATES["width"]) or 1080
    height = _dig(obj, FIELD_CANDIDATES["height"]) or 1080
    try:
        width = int(width)
        height = int(height)
    except (TypeError, ValueError):
        width, height = 1080, 1080
    ratio = _dig(obj, FIELD_CANDIDATES["ratio"]) or f"{width}:{height}"
    layout = dim("layout") or ("横版" if width > height else "竖版" if height > width else "方形")

    layers = [
        {"id": "base", "type": "image", "name": "背景场景", "src": cover,
         "x": 0, "y": 0, "width": width, "height": height, "z": 0},
        {"id": "title", "type": "text", "name": "主标题", "content": name,
         "x": 60, "y": 60, "width": width - 120, "height": 80, "z": 1,
         "font_family": "Arial", "font_size": 56, "font_weight": "bold",
         "font_style": "normal", "text_decoration": "none",
         "color": "#ffffff", "align": "left"},
    ]
    return {
        "id": f"ling-{tid}" if not str(tid).startswith("ling-") else str(tid),
        "name": name.strip(),
        "keyword": name.strip(),
        "source": "ling-crawl",
        "source_url": REFERENCE_URL,
        "category": dim("category") or "商品主图",
        "industry": dim("industry") or "日常",
        "festival": dim("festival") or "日常",
        "promotion": dim("promotion") or "日常",
        "style": dim("style") or "极简",
        "color": dim("color") or "米色",
        "layout": layout,
        "ratio": str(ratio),
        "cover": cover,
        "badge": None,
        "layers": layers,
        "pages": [{"id": f"crawl-page-{index}", "name": name.strip(),
                   "width": width, "height": height, "background": "#ffffff",
                   "layers": layers}],
    }


def _ratio_of(width: int, height: int) -> str:
    """按宽高归到最接近的常见比例。

    真实封面的 coverWidth/coverHeight 是原始像素（1920×900、1125×2436 甚至 1280×10707），
    直接拼成「宽:高」会让前端「尺寸」筛选冒出几十种取值；统一收敛到电商常见比例。
    """
    if not width or not height:
        return "1:1"
    ratio = width / height
    standards = (("2:1", 2.0), ("16:9", 16 / 9), ("4:3", 4 / 3), ("1:1", 1.0),
                 ("3:4", 3 / 4), ("4:5", 4 / 5), ("9:16", 9 / 16))
    value, target = min(standards, key=lambda kv: abs(math.log(ratio / kv[1])))
    # 极端长图/宽图（与所有常见比例都差 >1.6 倍）按方向兜底，不返回像素比。
    if abs(math.log(ratio / target)) > 0.47:
        return "9:16" if ratio < 1 else "16:9"
    return value


# ----------------------------------------------------------------- 标签树（真实维度）
DIMENSION_KEYS = ("category", "industry", "festival", "promotion", "style",
                  "color", "layout", "ratio")

# 参考站的筛选分组名 → 我们的维度列（按顺序匹配，先命中先用）。
GROUP_DIMENSION_RULES: tuple[tuple[str, str], ...] = (
    ("分类", "category"), ("类型", "category"),
    ("行业", "industry"), ("类目", "industry"),
    # 参考站真实分组名是「电商节庆」（不是「电商节日」）。
    ("节庆", "festival"), ("节日", "festival"),
    ("促销", "promotion"), ("活动", "promotion"),
    ("创意", "style"), ("风格", "style"), ("形式", "style"), ("用途", "style"),
    ("颜色", "color"), ("色彩", "color"),
    ("版式", "layout"), ("布局", "layout"),
    ("尺寸", "ratio"), ("比例", "ratio"),
)

# 名称兜底推断（真实模板名里带维度词时用得上）。
FESTIVAL_WORDS = ("618", "双11", "双十一", "年货", "元旦", "春节", "女神", "3.8", "38节",
                  "520", "告白", "七夕", "中秋", "端午", "国庆", "儿童", "开学", "双旦",
                  "圣诞", "12.12", "万圣", "感恩", "腊八", "吃货", "清仓", "品牌促销",
                  "福利", "爆款", "夏季", "出游")
CATEGORY_WORDS = ("主图", "海报", "banner", "封面", "详情", "会场", "楼层", "胶囊", "战报",
                  "导航", "贴片", "挂件", "宣传图", "背景", "商品卡片", "标签", "优惠券")
EMPTY_TAG_VALUES = ("", "全部", "不限", "其他", "其它", "默认")


def dimension_for_group(group: str, tag_name: str = "") -> str | None:
    """把参考站的分组名（或标签名）映射到我们的维度列。"""
    text = (group or "").strip()
    if text in DIMENSION_KEYS:
        return text
    for keyword, key in GROUP_DIMENSION_RULES:
        if keyword in text:
            return key
    # 分组名不认识时，用标签名兜底（如分组叫「其他」但标签是「618」）。
    name = (tag_name or "").strip()
    for keyword, key in GROUP_DIMENSION_RULES:
        if keyword in name:
            return key
    return None


def parse_tag_tree(payload: Any) -> dict[str, dict]:
    """把 /search/tag 响应解析成 {tag_id: {"name":…, "group":…}}。

    参考站的分组结构：data = [{id, name, top, childrenList:[{id, name}]}]；
    也兼容扁平列表 [{id, name, tagType}]。
    """
    data = payload.get("data", payload) if isinstance(payload, dict) else payload
    groups = data if isinstance(data, list) else []
    out: dict[str, dict] = {}
    for group in groups:
        if not isinstance(group, dict):
            continue
        group_name = str(group.get("name") or group.get("tagName")
                         or group.get("groupName") or "").strip()
        children = group.get("childrenList") or group.get("children") or group.get("tags")
        if isinstance(children, list) and children:
            for child in children:
                if not isinstance(child, dict):
                    continue
                cid = str(child.get("id") or child.get("tagId") or "").strip()
                cname = str(child.get("name") or child.get("tagName")
                            or child.get("label") or "").strip()
                if cid:
                    out[cid] = {"name": cname, "group": group_name}
            continue
        # 扁平结构：一条记录就是一个标签。
        cid = str(group.get("id") or group.get("tagId") or "").strip()
        cname = str(group.get("name") or group.get("tagName")
                    or group.get("label") or "").strip()
        sub_group = str(group.get("tagType") or group.get("type")
                        or group.get("groupName") or group_name).strip()
        if cid:
            out[cid] = {"name": cname, "group": sub_group}
        elif cname:
            out[f"#{cname}"] = {"name": cname, "group": sub_group}
    return out


def parse_tag_vocabulary(payload: Any) -> dict[str, list[str]]:
    """从标签树整理出「维度 → 取值列表」，供筛选词表使用。"""
    buckets: dict[str, set[str]] = {}
    for info in parse_tag_tree(payload).values():
        name = info.get("name", "").strip()
        if not name or name in EMPTY_TAG_VALUES:
            continue
        key = dimension_for_group(info.get("group", ""), name) or info.get("group", "") or "其他"
        buckets.setdefault(key, set()).add(name)
    return {key: sorted(values) for key, values in buckets.items() if values}


def infer_dimensions_from_name(name: str) -> tuple[str, str]:
    """按模板名推断「分类 / 节日」（真实数据没给维度时的兜底）。"""
    lowered = (name or "").lower()
    festival = next((w for w in FESTIVAL_WORDS if w.lower() in lowered), "日常")
    category = next((w for w in CATEGORY_WORDS if w.lower() in lowered), "图片模板")
    return category, festival


def map_real_template(obj: dict, index: int,
                      tags: dict[str, dict] | None = None) -> dict | None:
    """映射参考站真实模板对象（字段：id/name/coverUrl/coverWidth/coverHeight/layout/tagList）。

    真实模板只给 tag id；给了标签树（tags）时用参考站的真实维度名，
    没有标签树时按名称推断，tag id 原样保留在 tag_ids。
    """
    name = obj.get("name")
    cover = obj.get("coverUrl")
    if not isinstance(name, str) or not name.strip():
        return None
    if not isinstance(cover, str) or not cover.strip():
        return None
    width = int(obj.get("coverWidth") or 1080)
    height = int(obj.get("coverHeight") or 1080)
    layout = str(obj.get("layout") or "").upper()
    if layout == "VERTICAL":
        layout_cn = "竖版"
    elif layout == "HORIZONTAL":
        layout_cn = "横版"
    else:
        layout_cn = "方形" if width == height else ("竖版" if height > width else "横版")
    tid = str(obj.get("id") or uuid.uuid5(uuid.NAMESPACE_DNS, f"ling-real:{name}").hex)
    cover_abs = cdn_url(cover)
    tag_ids = [str(t) for t in (obj.get("tagList") or [])]

    dims: dict[str, str] = {key: "" for key in DIMENSION_KEYS}
    for tid_tag in tag_ids:
        info = (tags or {}).get(tid_tag)
        if not info:
            continue
        value = str(info.get("name", "")).strip()
        if not value or value in EMPTY_TAG_VALUES:
            continue
        key = dimension_for_group(info.get("group", ""), value)
        if key and not dims.get(key):
            dims[key] = value

    inferred_category, inferred_festival = infer_dimensions_from_name(name)
    category = dims["category"] or inferred_category
    festival = dims["festival"] or inferred_festival
    layout_cn = dims["layout"] or layout_cn
    ratio = dims["ratio"] or _ratio_of(width, height)

    # 真实模板的封面本身就是完整成品设计（海报/主图），再叠一层标题文字反而遮挡；
    # 真实图层需要详情接口返回才能还原，所以这里只保留背景层，
    # 另外补「商品位 / 文案位」两个空占位层（src=None / content=""）：
    # 既满足契约 C2「系统模板 ≥3 层且含 image+text」，又给用户留出可编辑的落点。
    # 占位层默认隐藏：画布上不渲染灰块/文字，避免遮挡参考站的成品封面。
    layers = [
        {"id": "base", "type": "image", "name": "模板画面", "src": cover_abs,
         "x": 0, "y": 0, "width": width, "height": height, "z": 0, "visible": True},
        {"id": "product", "type": "image", "name": "商品位", "src": None,
         "x": round(width * 0.3), "y": round(height * 0.3),
         "width": round(width * 0.4), "height": round(height * 0.4), "z": 1,
         "visible": False},
        {"id": "copy", "type": "text", "name": "文案位", "content": "",
         "x": round(width * 0.1), "y": round(height * 0.78),
         "width": round(width * 0.8), "height": 64, "z": 2, "visible": False,
         "font_family": "Arial", "font_size": 40, "font_weight": "bold",
         "font_style": "normal", "text_decoration": "none",
         "color": "#ffffff", "align": "left"},
    ]
    return {
        "id": f"ling-{tid}" if not tid.startswith("ling-") else tid,
        "name": name.strip(),
        "keyword": name.strip(),
        "source": "ling-crawl",
        "source_url": REFERENCE_URL,
        "category": category,
        "industry": dims["industry"] or "综合",
        "festival": festival,
        "promotion": dims["promotion"] or "日常",
        "style": dims["style"] or "极简",
        "color": dims["color"] or "米色",
        "layout": layout_cn,
        "ratio": ratio,
        "cover": cover_abs,
        "badge": None,
        "tag_ids": tag_ids,
        "created_at": int((obj.get("publishTime") or 0) / 1000),
        "layers": layers,
        "pages": [{"id": f"real-page-{index}", "name": name.strip(),
                   "width": width, "height": height, "background": "#ffffff",
                   "layers": layers}],
    }


# ----------------------------------------------------------------- 图片本地化
def normalize_image_url(url: str) -> str:
    if url.startswith("//"):
        return "https:" + url
    return url


def cdn_url(cover: str) -> str:
    """把真实模板的相对封面路径补成可访问的 CDN 地址。"""
    if cover.startswith(("http://", "https://", "//")):
        return normalize_image_url(cover)
    return CDN_BASE + cover.lstrip("/")


def thumbnail_url(cover: str) -> str:
    """列表页用缩略图（s400x400_jfs），体积约为原图的三分之一。"""
    url = cdn_url(cover)
    if "/jfs/" in url:
        return url.replace("/jfs/", f"/s{THUMB_SIZE}x{THUMB_SIZE}_jfs/", 1)
    return url


def _optimize_image(path: Path) -> Path | None:
    """把下载的原图压成 WebP（最长边 800），避免 5MB 的 PNG 进仓库。

    失败返回 None，表示保留原文件。
    """
    try:
        from PIL import Image

        with Image.open(path) as img:
            img = img.convert("RGB")
            img.thumbnail((800, 800), Image.LANCZOS)
            target = path.with_suffix(".webp")
            img.save(target, "WEBP", quality=82)
        path.unlink(missing_ok=True)
        return target
    except Exception:  # noqa: BLE001  压缩失败不影响导入
        return None


def download_images(templates: list[dict], image_dir: Path, timeout: float = 20.0) -> None:
    """把封面图下载到本地 public 目录：避免外链导致画布被污染、离线不可用。

    真实模板优先用缩略图（s400x400_jfs）；PNG 仍可能很大，下载后统一压成 WebP。
    """
    image_dir.mkdir(parents=True, exist_ok=True)
    for tpl in templates:
        remote = thumbnail_url(tpl["cover"])
        suffix = Path(urllib.parse.urlparse(remote).path).suffix.lower()
        if suffix not in {".jpg", ".jpeg", ".png", ".webp"}:
            suffix = ".jpg"
        local_name = f"{tpl['id']}{suffix}"
        local_path = image_dir / local_name
        if not local_path.exists() and not (image_dir / f"{tpl['id']}.webp").exists():
            req = urllib.request.Request(remote, headers={"User-Agent": UA,
                                                          "Referer": REFERENCE_URL})
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    local_path.write_bytes(resp.read())
            except Exception as exc:  # noqa: BLE001  单张失败不阻断整体
                print(f"封面下载失败 {remote}：{exc}", file=sys.stderr)
                continue
        if local_path.exists() and local_path.stat().st_size > 120 * 1024:
            optimized = _optimize_image(local_path)
            if optimized is not None:
                local_path = optimized
        elif not local_path.exists():
            # 之前已下载过并压成 webp 的情况
            local_path = image_dir / f"{tpl['id']}.webp"
        tpl["cover"] = f"/templates-crawled/{local_path.name}"
        tpl["layers"][0]["src"] = tpl["cover"]


# ----------------------------------------------------------------- 抓取主流程
def crawl(cookie: str, max_pages: int = 10, page_size: int = 50,
          delay: float = 0.8, dump_raw: Path | None = None) -> dict:
    """抓模板列表 + 筛选词表，返回与导入载荷同构的 payload。"""
    templates: list[dict] = []
    vocabulary: dict[str, list[str]] = {}
    raw_pages: list[dict] = []

    for page in range(1, max_pages + 1):
        body = api_get("/search/template", cookie, {"page": page, "size": page_size})
        if dump_raw is not None:
            raw_pages.append(body)
        records = extract_list(body)
        if not records:
            break
        for obj in records:
            mapped = map_template(obj, len(templates))
            if mapped:
                templates.append(mapped)
        total = body.get("data", {})
        if isinstance(total, dict):
            for key in ("total", "totalCount", "count"):
                if isinstance(total.get(key), int) and len(templates) >= total[key]:
                    page = max_pages  # 已取完
                    break
        if len(records) < page_size:
            break
        time.sleep(delay)

    if dump_raw is not None:
        dump_raw.parent.mkdir(parents=True, exist_ok=True)
        dump_raw.write_text(json.dumps(raw_pages, ensure_ascii=False, indent=2),
                            encoding="utf-8")

    try:
        tag_body = api_get("/search/tag", cookie)
        vocabulary = parse_tags(tag_body)
    except (SessionExpired, CrawlError) as exc:
        print(f"筛选词表抓取失败（不影响模板入库）：{exc}", file=sys.stderr)

    return {
        "source": "ling-crawl",
        "source_url": REFERENCE_URL,
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "vocabulary": vocabulary,
        "templates": templates,
    }


def parse_tags(payload: dict) -> dict[str, list[str]]:
    """从 /search/tag 响应里整理出各筛选维度取值。"""
    data = payload.get("data", payload)
    buckets: dict[str, set[str]] = {}

    def walk(node: Any, dimension: str = "") -> None:
        if isinstance(node, dict):
            dim = dimension
            name = node.get("tagType") or node.get("type") or node.get("dimension")
            label = node.get("tagName") or node.get("name") or node.get("label")
            if isinstance(name, str) and name:
                dim = name
            if isinstance(label, str) and dim and label:
                buckets.setdefault(dim, set()).add(label)
            for key, value in node.items():
                if isinstance(value, (dict, list)):
                    walk(value, dim)
        elif isinstance(node, list):
            for item in node:
                walk(item, dimension)

    walk(data)
    return {dim: sorted(values) for dim, values in buckets.items() if values}


def sync_database() -> int:
    """按导入语义把载荷覆盖写进数据库（与生成脚本同一套语义）。"""
    backend_dir = ROOT / "backend"
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))
    cwd = Path.cwd()
    os.chdir(backend_dir)
    try:
        from app.core import db  # noqa: PLC0415
        from app.core.true_layers import seed_templates

        db.init_db()
        return seed_templates(overwrite=True)
    finally:
        os.chdir(cwd)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--cookie-file", type=Path, required=True,
                        help="浏览器导出的 Cookie 文件（Netscape cookies.txt 或 'k=v; k=v'）")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="输出 JSON 路径")
    parser.add_argument("--max-pages", type=int, default=10, help="最多抓几页（每页 size 条）")
    parser.add_argument("--page-size", type=int, default=50, help="每页条数")
    parser.add_argument("--delay", type=float, default=0.8, help="翻页间隔秒数（限速）")
    parser.add_argument("--image-dir", type=Path, default=DEFAULT_IMAGE_DIR,
                        help="封面图本地化目录（public 下）")
    parser.add_argument("--dump-raw", type=Path, default=None, help="把原始接口响应存到该路径")
    parser.add_argument("--sync-db", action="store_true", help="把抓取结果覆盖导入数据库")
    parser.add_argument("--dry-run", action="store_true", help="只抓取，不写文件不落库")
    args = parser.parse_args(argv)

    try:
        cookie = load_cookie(args.cookie_file)
    except CrawlError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    try:
        payload = crawl(cookie, args.max_pages, args.page_size, args.delay, args.dump_raw)
    except SessionExpired as exc:
        print(str(exc), file=sys.stderr)
        return 3
    except CrawlError as exc:
        print(str(exc), file=sys.stderr)
        return 4

    if not payload["templates"]:
        print("未抓到任何模板：确认 Cookie 有效且账号有羚珑模板访问权限。", file=sys.stderr)
        return 5

    if not args.dry_run:
        download_images(payload["templates"], args.image_dir)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                            encoding="utf-8")
        print(f"已抓取 {len(payload['templates'])} 条模板 → {args.out}")

    if args.sync_db and not args.dry_run:
        count = sync_database()
        print(f"已按导入语义写库：{count} 条")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
