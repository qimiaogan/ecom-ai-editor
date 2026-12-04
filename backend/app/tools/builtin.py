"""内置编辑工具（自研实现，全部注册进 ToolSpec 注册表）。

每个工具签名统一：(image, params) -> ToolResult，纯图进图出。
模型调用统一走 Provider 抽象，去痕统一走 edits.fusion.deai。
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from app.edits import fusion, mask as mask_ops, pixels, segment
from app.edits.fusion import deai
from app.providers.base import FillRequest, GenerateRequest
from app.providers.router import resolve_provider
from app.core.store import get_asset_image
from app.ratios import Ratio, size_of
from app.tools.base import ToolParam, ToolResult, ToolSpec, register

Stroke = tuple  # (x, y, radius, value)

# 白底主图：模型对“白底”中文/英文提示遵循度不足，需显式写出色值与负面约束。
_WHITE_HINTS = (
    "白底", "白背景", "白色背景", "白色摄影棚", "纯白",
    "white background", "white bg", "white studio",
)
_WHITE_SUFFIX = (
    "；背景必须是纯白色 #FFFFFF，均匀无渐变、无投影、无杂物；"
    "商品主体与原像素保持不变，边缘干净锐利"
)
_WHITE_NEGATIVE = "深色背景, 灰色背景, 渐变, 阴影, 投影, 杂物, 文字, 水印"


def _is_white_intent(prompt: str) -> bool:
    lowered = prompt.lower()
    return any(hint in lowered for hint in _WHITE_HINTS)


def _prepare_fill_prompt(prompt: str, negative: str = "") -> tuple[str, str]:
    """仅当用户明确要求白底时追加强约束，避免篡改其它背景意图（@b1）。"""
    if not _is_white_intent(prompt):
        return prompt, negative
    merged = ", ".join(part for part in (negative, _WHITE_NEGATIVE) if part)
    return prompt + _WHITE_SUFFIX, merged


def _polish_white_background(out: Image.Image, mask: Image.Image) -> Image.Image:
    """白底意图下把背景选区内像素统一为纯白，主体原像素不动。

    真机观察：模型每次出图背景灰度在 190~245 波动，近白阈值无法稳定命中；
    背景区域（mask≥200）本来就是「要被替换成白底」的像素，直接置 255 最可靠。
    mask 边缘 1..199 保留渐变，避免出现硬边。
    """
    mA = np.asarray(mask.convert("L"))
    if (mA >= 200).mean() > 0.9:  # 无主体（u2net 对纯色图失效），不把整张图刷白
        return out
    arr = np.asarray(out.convert("RGB")).astype(np.uint8)
    arr[mA >= 200] = (255, 255, 255)
    return Image.fromarray(arr, "RGB")


def _build_mask(img: Image.Image, p: dict) -> Image.Image:
    """按参数生成选区：优先显式 mask 来源 > 点选 > 笔刷 > 自动背景。"""
    if p.get("points"):
        m = segment.point_mask(img, [(int(x), int(y), int(v)) for x, y, v in p["points"]])
    else:
        m = segment.auto_background_mask(img)

    if p.get("strokes"):
        m = mask_ops.paint_strokes(m, [(int(x), int(y), int(r), int(v)) for x, y, r, v in p["strokes"]])

    m = mask_ops.normalize(m)
    # P0-4 边缘精修：expand 扩背景选区 → erode 收背景选区（保护主体边缘）
    expand_px = int(p.get("expand", 0) or 0)
    if expand_px > 0:
        m = mask_ops.dilate(m, expand_px)
    erode_px = int(p.get("erode", 0) or 0)
    if erode_px > 0:
        m = mask_ops.erode(m, erode_px)
    if p.get("layers"):
        from app.edits.layers import intersect_layers

        m = intersect_layers(p["layers"], m)
    feather_px = int(p.get("feather", 3) or 0)
    if feather_px > 0:
        m = mask_ops.feather(m, feather_px)
    return m


def _blend_with_bg(out: Image.Image, bg: Image.Image, m: Image.Image, alpha: float) -> Image.Image:
    """在 mask 区域把去痕结果与原始素材底按 alpha 混合（效果校准，降低 AI 伪影）。"""
    o = np.asarray(out.convert("RGB")).astype(float)
    b = np.asarray(bg.convert("RGB")).astype(float)
    w = (np.asarray(m.convert("L")).astype(float) / 255.0) * alpha
    mixed = o * (1 - w[..., None]) + b * w[..., None]
    return Image.fromarray(mixed.astype(np.uint8), "RGB")


# ─────────────────────────── 换背景 ───────────────────────────
def _parse_hex_color(value: str) -> tuple[int, int, int]:
    """解析 #RRGGBB / #RGB，非法值显式报错（系统边界校验，@s2/@s5）。"""
    if not isinstance(value, str) or not value.startswith("#"):
        raise ValueError(f"solid_color 必须是 HEX 颜色（#RRGGBB 或 #RGB），收到：{value!r}")
    text = value[1:]
    if len(text) == 3:
        text = "".join(c * 2 for c in text)
    if len(text) != 6 or any(c not in "0123456789abcdefABCDEF" for c in text):
        raise ValueError(f"solid_color HEX 格式非法：{value!r}")
    return tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))


def _background_replace(img: Image.Image, p: dict) -> ToolResult:
    m = _build_mask(img, p)

    # 纯色模式优先于素材/prompt（@s3）：不调模型、不读素材，alpha 合成保主体像素
    solid = p.get("solid_color")
    if solid:
        rgb = _parse_hex_color(solid)
        flat = Image.new("RGB", img.size, rgb)
        out = pixels.composite_over(img, flat, m)
        return ToolResult(out, {"mode": "solid", "solid_color": solid.upper(),
                                "provider": "solid", "coverage": mask_ops.coverage(m)})

    asset_id = p.get("bg_asset_id")
    if asset_id:
        # 素材模式：不调生成模型（省成本 / 可离线，@s5），直接以素材图作背景
        bg = p.get("_bg_asset_image")  # 路由层已校验存在 + 授权并注入
        if bg is None:
            bg = get_asset_image(asset_id)
        if bg is None:
            # 不应触达（路由已拦截）；兜底显式失败，绝不静默降级（@b1）
            raise ValueError("背景素材不可用")
        # @b6 比例不匹配自动 cover resize 成画布，不报错
        bg_canvas = pixels.resize_to(bg, img.size, mode="cover")
        blend = float(p.get("blend", 1.0))
        if blend < 0.0 or blend > 1.0:
            blend = max(0.0, min(1.0, blend))  # @b1 越界 clamp，不报错
        # 真实照片素材必须走 alpha 合成，不能用 deai（Poisson+光照匹配会把
        # 素材色往原图拉、在主体边界产生白紫光晕）。主体像素严格来自原图，
        # mask 只作软边过渡（feather 已在 _build_mask 完成）。
        out = pixels.composite_over(img, bg_canvas, m)
        # 效果校准：blend<1 时在 mask 区域把素材底按 (1-blend) 回混
        if blend < 1.0:
            out = _blend_with_bg(out, bg_canvas, m, 1.0 - blend)
        return ToolResult(out, {"mode": "asset", "asset_id": asset_id,
                                "provider": "asset", "blend": blend})

    # prompt 模式（@s4 向后兼容：模型生成背景）
    prompt, negative = _prepare_fill_prompt(
        p.get("prompt") or "干净的白色摄影棚背景，柔和顶光",
        p.get("negative_prompt", ""),
    )
    provider = resolve_provider("background_replace", p.get("provider"))
    filled = provider.fill(
        FillRequest(image=img, mask=m, prompt=prompt, seed=p.get("seed"),
                    negative_prompt=negative)
    )
    out = deai(
        img, filled.image, m,
        lighting=float(p.get("lighting", 1.0)),
        grain=float(p.get("grain", 0.6)),
    )
    if _is_white_intent(p.get("prompt") or "干净的白色摄影棚背景，柔和顶光"):
        out = _polish_white_background(out, m)
    return ToolResult(out, {"provider": filled.provider, "coverage": mask_ops.coverage(m)})


# ─────────────────────────── SKU 多色 ───────────────────────────
def _recolor(img: Image.Image, p: dict) -> ToolResult:
    """局部改色：只改选区内的色相/饱和度，保留明暗与纹理（不重拍）。"""
    target = p.get("target_color") or "#C8102E"
    strength = float(p.get("strength", 1.0))
    m = _build_mask(img, p)

    hexv = target.lstrip("#")
    r, g, b = (int(hexv[i:i + 2], 16) for i in (0, 2, 4))
    tgt_hsv = np.asarray(Image.new("RGB", (1, 1), (r, g, b)).convert("HSV")).astype(np.float32)[0, 0]
    tgt_h, tgt_s = tgt_hsv[0], tgt_hsv[1]

    base = pixels.to_rgb(img)
    hsv = np.asarray(base.convert("HSV")).astype(np.float32)
    sel = np.asarray(m.convert("L").resize(base.size)) >= 128

    if sel.any():
        cur_h = np.median(hsv[..., 0][sel])
        delta = ((tgt_h - cur_h + 90) % 180) - 90     # 色相环最短路径
        hsv[..., 0][sel] = (hsv[..., 0][sel] + delta * strength) % 180
        hsv[..., 1][sel] = hsv[..., 1][sel] * (1 - strength) + tgt_s * strength

    out = Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")
    out = Image.composite(out, base, mask_ops.feather(m, 2).convert("L").resize(base.size))
    return ToolResult(out, {"target_color": target, "coverage": mask_ops.coverage(m)})


# ─────────────────────────── 去杂物 ───────────────────────────
def _erase(img: Image.Image, p: dict) -> ToolResult:
    prompt = p.get("prompt") or "干净的空白背景，无物体，延续周围纹理"
    m = _build_mask(img, p)
    provider = resolve_provider("erase", p.get("provider"))
    filled = provider.fill(FillRequest(image=img, mask=m, prompt=prompt, seed=p.get("seed")))
    out = deai(img, filled.image, m, lighting=1.0, grain=float(p.get("grain", 0.5)))
    return ToolResult(out, {"provider": filled.provider, "coverage": mask_ops.coverage(m)})


# ─────────────────────────── 抠图 ───────────────────────────
def _matting(img: Image.Image, p: dict) -> ToolResult:
    """抠主体输出透明底 PNG（可选白底）。"""
    fg = mask_ops.normalize(segment.auto_background_mask(img))
    fg = Image.fromarray(255 - np.asarray(fg), "L")     # 反选：主体=255
    fg = mask_ops.dilate(fg, int(p.get("expand", 2)))
    fg = mask_ops.feather(fg, int(p.get("feather", 1)))

    if p.get("white_bg", False):
        canvas = Image.new("RGB", img.size, (255, 255, 255))
        canvas.paste(pixels.to_rgb(img), (0, 0), fg)
        return ToolResult(canvas, {"mode": "white_bg"})

    rgba = pixels.to_rgb(img).convert("RGBA")
    rgba.putalpha(fg)
    return ToolResult(rgba, {"mode": "alpha", "coverage": mask_ops.coverage(fg)})


# ─────────────────────────── 调色 ───────────────────────────
def _adjust(img: Image.Image, p: dict) -> ToolResult:
    out = pixels.adjust(
        img,
        brightness=float(p.get("brightness", 1.0)),
        contrast=float(p.get("contrast", 1.0)),
        saturation=float(p.get("saturation", 1.0)),
        temperature=float(p.get("temperature", 0.0)),
    )
    return ToolResult(out, {"applied": {k: p.get(k) for k in
                                        ("brightness", "contrast", "saturation", "temperature")}})


# ─────────────────────────── 多尺寸交付 ───────────────────────────
def _deliver(img: Image.Image, p: dict) -> ToolResult:
    ratio = Ratio(p.get("ratio") or Ratio.SQUARE)
    mode = "cover" if p.get("mode", "cover") == "cover" else "contain"
    out = pixels.resize_to(img, size_of(ratio), mode=mode)
    return ToolResult(out, {"ratio": str(ratio), "size": size_of(ratio), "mode": mode})


# ─────────────────────────── 文生图 ───────────────────────────
def _replace_region(img: Image.Image, p: dict) -> ToolResult:
    """AI 局部替换：按 prompt 重绘选区（换材质/换物体），融合后只改 mask 内。"""
    prompt = p.get("prompt") or "保持原图光照与纹理，替换为指定材质"
    rect = p.get("rect")
    if isinstance(rect, str) and rect.strip():
        rect = [int(v) for v in rect.replace(",", " ").split()]
    if isinstance(rect, (list, tuple)) and len(rect) == 4:
        m = mask_ops.from_rect(img.size, tuple(int(v) for v in rect))
    else:
        m = _build_mask(img, p)
    m = mask_ops.normalize(m)
    provider = resolve_provider("replace_region", p.get("provider"))
    filled = provider.fill(FillRequest(image=img, mask=m, prompt=prompt, seed=p.get("seed")))
    out = deai(img, filled.image, m,
               lighting=float(p.get("lighting", 1.0)), grain=float(p.get("grain", 0.5)))
    strength = max(0.0, min(1.0, float(p.get("strength", 1.0))))
    if strength < 1.0:
        out = Image.blend(pixels.to_rgb(img), out, strength)
    arr = np.asarray(out.convert("RGB")).copy()
    base = np.asarray(pixels.to_rgb(img))
    outside = np.asarray(m) < 128
    arr[outside] = base[outside]
    out = Image.fromarray(arr, "RGB")
    return ToolResult(out, {"provider": filled.provider, "coverage": mask_ops.coverage(m)})


def _text_to_image(img: Image.Image | None, p: dict) -> ToolResult:
    """文本生成商品主图/营销图（generate 类工具，无需源图）。"""
    prompt = p.get("prompt") or "电商产品主图，白色背景，专业摄影"
    width, height = int(p.get("width", 1024)), int(p.get("height", 1024))
    if not (64 <= width <= 2048 and 64 <= height <= 2048) or width * height > 4_000_000:
        raise ValueError("生成尺寸超出允许范围（64~2048，面积≤400万像素）")
    provider = resolve_provider("text_to_image", p.get("provider"))
    out = provider.generate(GenerateRequest(
        prompt=prompt,
        negative_prompt=p.get("negative_prompt", ""),
        seed=p.get("seed"),
        width=width,
        height=height,
    ))
    return ToolResult(out.image, {"provider": out.provider, "mode": "generate"})


register(ToolSpec(
    name="background_replace",
    label="换背景",
    description="保留商品原像素，只重绘背景区域，并做无缝融合与光照匹配。",
    handler=_background_replace,
    category="region",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("prompt", description="新背景描述"),
        ToolParam("strokes", type="strokes", description="笔刷微调 [(x,y,r,255重绘/0保留)]"),
        ToolParam("points", type="strokes", description="点选 [(x,y,1前景/0背景)]"),
        ToolParam("feather", type="int", default=3, description="边缘羽化 px"),
        ToolParam("expand", type="int", default=0, description="扩张背景选区 px（去主体周围残留原背景）"),
        ToolParam("erode", type="int", default=0, description="收缩背景选区 px（保护主体边缘不被替换）"),
        ToolParam("lighting", type="float", default=1.0, description="光照匹配强度 0~1"),
        ToolParam("grain", type="float", default=0.6, description="颗粒匹配强度 0~1"),
        ToolParam("blend", type="float", default=1.0, description="素材底回混强度 0~1（<1 降低 AI 伪影）"),
        ToolParam("provider", description="模型 provider（默认取配置）"),
        ToolParam("seed", type="int", description="随机种子，保证可复现"),
        ToolParam("bg_asset_id", description="背景素材ID：不调模型，用素材图作背景（与 prompt 二选一）"),
        ToolParam("solid_color", type="color", description="纯色背景 HEX（#RRGGBB/#RGB），优先于素材与 prompt"),
        ToolParam("layers", type="strokes", description="服务端权威图层（由 API 注入，勿手动传）"),
    ],
))

register(ToolSpec(
    name="recolor",
    label="局部改色（SKU 多色）",
    description="只改选区色相/饱和度，保留明暗纹理，用于同款多色不重拍。",
    handler=_recolor,
    category="region",
    queued=False,
    params=[
        ToolParam("target_color", default="#C8102E", description="目标色 #RRGGBB"),
        ToolParam("strength", type="float", default=1.0, description="改色强度 0~1"),
        ToolParam("strokes", type="strokes", description="笔刷选区"),
        ToolParam("points", type="strokes", description="点选"),
        ToolParam("layers", type="strokes", description="服务端权威图层（API 注入）"),
    ],
))

register(ToolSpec(
    name="replace_region",
    label="AI 局部替换",
    description="按描述重绘选区内容（换材质/换物体/按提示局部重画），保留未选区域原像素。",
    handler=_replace_region,
    category="region",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("prompt", description="替换后的内容描述（材质/物体/风格）"),
        ToolParam("rect", type="str", description="矩形选区 [x0,y0,x1,y1]（可选）"),
        ToolParam("strength", type="float", default=1.0, description="替换强度"),
        ToolParam("strokes", type="strokes", description="笔刷微调"),
        ToolParam("points", type="strokes", description="点选"),
        ToolParam("lighting", type="float", default=1.0, description="光照匹配强度"),
        ToolParam("grain", type="float", default=0.5, description="颗粒匹配强度"),
        ToolParam("provider", description="模型 provider"),
        ToolParam("seed", type="int", description="随机种子"),
    ],
))

register(ToolSpec(
    name="erase",
    label="去杂物",
    description="消除选区内的物体并补齐背景，边缘做无缝融合。",
    handler=_erase,
    category="region",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("prompt", description="消除后应如何补齐"),
        ToolParam("strokes", type="strokes", description="笔刷选区"),
        ToolParam("points", type="strokes", description="点选"),
        ToolParam("seed", type="int", description="随机种子"),
    ],
))

register(ToolSpec(
    name="matting",
    label="抠图",
    description="抠出主体，输出透明底或白底图。",
    handler=_matting,
    category="retouch",
    queued=False,
    params=[
        ToolParam("white_bg", type="bool", default=False, description="true=白底，false=透明底"),
        ToolParam("expand", type="int", default=2, description="边缘外扩 px"),
        ToolParam("feather", type="int", default=1, description="边缘羽化 px"),
    ],
))

register(ToolSpec(
    name="adjust",
    label="调色",
    description="亮度 / 对比度 / 饱和度 / 色温调整，即时预览。",
    handler=_adjust,
    category="retouch",
    queued=False,
    params=[
        ToolParam("brightness", type="float", default=1.0),
        ToolParam("contrast", type="float", default=1.0),
        ToolParam("saturation", type="float", default=1.0),
        ToolParam("temperature", type="float", default=0.0, description="色温 -0.2~0.2，正偏暖"),
    ],
))

register(ToolSpec(
    name="deliver",
    label="多尺寸交付",
    description="按电商投放比例输出指定尺寸（1:1 / 4:5 / 9:16 等）。",
    handler=_deliver,
    category="deliver",
    queued=False,
    params=[
        ToolParam("ratio", default="1:1", type="enum",
                  options=[str(r) for r in Ratio], description="投放比例"),
        ToolParam("mode", default="cover", type="enum", options=["cover", "contain"],
                  description="cover=裁切填满，contain=留白补齐"),
    ],
))

def _flip_horizontal(img: Image.Image, p: dict) -> ToolResult:
    return ToolResult(img.transpose(Image.Transpose.FLIP_LEFT_RIGHT), {"flip": "horizontal"})


def _flip_vertical(img: Image.Image, p: dict) -> ToolResult:
    return ToolResult(img.transpose(Image.Transpose.FLIP_TOP_BOTTOM), {"flip": "vertical"})


def _crop(img: Image.Image, p: dict) -> ToolResult:
    raw = p.get("box")
    if not raw or len(raw) != 4:
        return ToolResult(img.copy(), {"crop": None})
    x0, y0, x1, y1 = (int(v) for v in raw)
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.width, x1), min(img.height, y1)
    if x1 <= x0 or y1 <= y0:
        return ToolResult(img.copy(), {"crop": None})
    return ToolResult(img.crop((x0, y0, x1, y1)), {"crop": [x0, y0, x1, y1]})


def _rotate_90(img: Image.Image, p: dict) -> ToolResult:
    direction = str(p.get("direction", "cw")).lower()
    transpose = Image.Transpose.ROTATE_90 if direction == "ccw" else Image.Transpose.ROTATE_270
    return ToolResult(img.transpose(transpose), {"rotate": direction})


def _upscale(img: Image.Image, p: dict) -> ToolResult:
    try:
        scale = float(p.get("scale", 1) or 1)
    except (TypeError, ValueError):
        scale = 1.0
    scale = max(1.0, min(4.0, scale))
    if scale == 1.0:
        return ToolResult(img.copy(), {"upscale": 1})
    size = (int(img.width * scale), int(img.height * scale))
    resample = getattr(getattr(Image, "Resampling", Image), "LANCZOS")
    out = img.resize(size, resample)
    if p.get("sharpen"):
        out = out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=120, threshold=3))
    return ToolResult(out, {"upscale": scale, "size": list(size)})


# ───────────────────── 30 outpaint（扩图） ─────────────────────
_OUTPAINT_DIRECTIONS = {"left", "right", "top", "bottom", "all"}


def _outpaint(img: Image.Image, p: dict) -> ToolResult:
    """在原图外扩展画布，扩展区交给 provider 按 prompt 重绘；原像素严格保留。"""
    direction = str(p.get("direction", "all")).lower()
    if direction not in _OUTPAINT_DIRECTIONS:
        raise ValueError(f"direction 必须是 {sorted(_OUTPAINT_DIRECTIONS)} 之一")
    try:
        ratio = float(p.get("ratio", 0.25) or 0)
    except (TypeError, ValueError) as e:
        raise ValueError("ratio 必须是 0~2 的数值") from e
    if ratio <= 0 or ratio > 2:
        raise ValueError("ratio 必须大于 0 且不超过 2")

    w, h = img.size
    dw, dh = int(w * ratio), int(h * ratio)
    left = dw if direction in ("left", "all") else 0
    right = dw if direction in ("right", "all") else 0
    top = dh if direction in ("top", "all") else 0
    bottom = dh if direction in ("bottom", "all") else 0
    if left + right + top + bottom == 0:
        raise ValueError("direction 参数未产生扩展区域")
    size = (w + left + right, h + top + bottom)

    canvas = Image.new("RGB", size, (255, 255, 255))
    canvas.paste(pixels.to_rgb(img), (left, top))
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rectangle((0, 0, size[0] - 1, size[1] - 1), fill=255)
    ImageDraw.Draw(m).rectangle((left, top, left + w - 1, top + h - 1), fill=0)

    provider = resolve_provider("outpaint", p.get("provider"))
    filled = provider.fill(FillRequest(
        image=canvas, mask=m,
        prompt=p.get("prompt") or "延续原图光线与纹理，扩展商品背景",
        seed=p.get("seed"),
    ))
    out = pixels.composite_over(canvas, filled.image, m)
    # 主体区严格来自原图（真模型可能在 mask 边界渗出，做一道硬约束）
    out.paste(pixels.to_rgb(img), (left, top))
    return ToolResult(out, {
        "provider": filled.provider, "direction": direction, "ratio": ratio,
        "size": list(size), "original_offset": [left, top],
    })


# ───────────────────── 31 upscale premium（真模型超分） ─────────────────────
def _upscale_pro(img: Image.Image, p: dict) -> ToolResult:
    """premium 档：走 provider.upscale（真模型重绘细节）；mock 档显式标记本地近似。"""
    try:
        scale = float(p.get("scale", 2) or 2)
    except (TypeError, ValueError) as e:
        raise ValueError("scale 必须是数值") from e
    scale = max(1.0, min(4.0, scale))
    provider = resolve_provider("upscale_pro", p.get("provider"))
    out = provider.upscale(img, scale, p.get("prompt") or "")
    return ToolResult(out, {"provider": provider.name, "upscale": scale,
                            "size": list(out.size)})


# ───────────────────── 32 layer_split（拆层） ─────────────────────
def _layer_split(img: Image.Image, p: dict) -> ToolResult:
    """输出主体层（透明底 RGBA）与背景层（inpaint 重建），供图层文档写回。"""
    fg_mask = mask_ops.normalize(segment.auto_background_mask(img))
    subject_alpha = Image.fromarray(
        255 - np.asarray(fg_mask), "L"
    )  # 背景选区 255 → 主体 255
    subject_alpha = mask_ops.dilate(subject_alpha, int(p.get("expand", 1)))
    subject_alpha = mask_ops.feather(subject_alpha, int(p.get("feather", 1)))
    rgba = pixels.to_rgb(img).convert("RGBA")
    rgba.putalpha(subject_alpha)

    # 背景重建：只重绘「原主体所在区域」，原背景像素必须严格保留。
    subject_mask = Image.fromarray(255 - np.asarray(fg_mask), "L")
    provider = resolve_provider("layer_split", p.get("provider"))
    filled = provider.fill(FillRequest(
        image=img.convert("RGB"), mask=mask_ops.normalize(subject_mask),
        prompt=p.get("prompt") or "移除主体后补全背景，保持原背景色调与纹理",
        seed=p.get("seed"),
    ))
    background = pixels.composite_over(img, filled.image, subject_mask)
    return ToolResult(
        pixels.to_rgb(img).copy(),
        {"provider": filled.provider, "coverage": mask_ops.coverage(subject_alpha),
         "layers": ["subject", "background"]},
        assets={"subject": rgba, "background": background},
    )


# ───────────────────── 33 brush（独立笔刷） ─────────────────────
def _rasterize_polylines(size: tuple[int, int], strokes: list, radius: int = 3) -> Image.Image:
    """strokes = [[[x,y], [x,y], ...], ...]：连续折线 + 端点圆帽，避免只画散点。"""
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    radius = max(1, min(64, int(radius)))
    for path in strokes:
        pts = [(int(x), int(y)) for x, y in path]
        if not pts:
            continue
        if len(pts) >= 2:
            d.line(pts, fill=255, width=2 * radius + 1, joint="curve")
        for x, y in pts:
            d.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
    return m


def _brush(img: Image.Image, p: dict) -> ToolResult:
    """独立笔刷：按颜色绘制或擦除（RGBA alpha=0），支持连续笔画。"""
    color = p.get("color") or "#FFFFFF"
    rgb = _parse_hex_color(color)  # 非法颜色显式报错（@b）
    strokes = p.get("strokes") or []
    if not isinstance(strokes, (list, tuple)) or not strokes:
        raise ValueError("strokes 必须提供至少一条笔画")
    try:
        radius = int(p.get("radius", 3) or 3)
    except (TypeError, ValueError) as e:
        raise ValueError("radius 必须是整数") from e
    m = _rasterize_polylines(img.size, strokes, radius)
    erase = bool(p.get("erase", False))
    base = pixels.to_rgb(img).convert("RGBA")
    if erase:
        alpha = np.where(np.asarray(m) >= 128, 0, 255).astype(np.uint8)
        base.putalpha(Image.fromarray(alpha, "L"))
        out = base
    else:
        flat = Image.new("RGBA", img.size, rgb + (255,))
        out = Image.composite(flat, base, m)
        out = out.convert("RGB")
    return ToolResult(out, {"color": color.upper(), "erase": erase,
                            "radius": max(1, min(64, radius)), "strokes": len(strokes)})


for _name, _label, _handler in (
    ("flip_horizontal", "水平翻转", _flip_horizontal),
    ("flip_vertical", "垂直翻转", _flip_vertical),
    ("crop", "裁剪", _crop),
    ("rotate_90", "旋转 90°", _rotate_90),
    ("upscale", "放大 / 超分", _upscale),
):
    _params = (
        [ToolParam("box", type="strokes", description="裁剪框 [x0,y0,x1,y1]")]
        if _name == "crop"
        else [ToolParam("direction", type="enum", default="cw", options=["cw", "ccw"],
                        description="旋转方向：cw 顺时针 / ccw 逆时针")]
        if _name == "rotate_90"
        else [ToolParam("scale", type="float", default=1, description="放大倍率 1~4"),
              ToolParam("sharpen", type="bool", default=False, description="放大后柔化锐化")]
    )
    register(ToolSpec(
        name=_name, label=_label, description=f"{_label}画布（本地像素变换，不调模型）。",
        handler=_handler, category="retouch", queued=False, params=_params,
    ))


register(ToolSpec(
    name="outpaint",
    label="扩图 / 延展画布",
    description="按方向与比例扩展画布，扩展区由模型按 prompt 重绘，原图像素严格保留。",
    handler=_outpaint,
    category="retouch",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("direction", type="enum", default="all",
                  options=["all", "left", "right", "top", "bottom"], description="扩展方向"),
        ToolParam("ratio", type="float", default=0.25, description="扩展比例 0~2（相对原边长）"),
        ToolParam("prompt", description="扩展区背景描述"),
        ToolParam("provider", description="模型 provider（默认取配置）"),
        ToolParam("seed", type="int", description="随机种子"),
    ],
))

register(ToolSpec(
    name="upscale_pro",
    label="AI 超分（增强档）",
    description="provider 在目标尺寸重绘细节（非专用 SR，原像素可能变化）；本地快速档请用 upscale。",
    handler=_upscale_pro,
    category="retouch",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("scale", type="float", default=2, description="放大倍率 1~4"),
        ToolParam("prompt", description="超分细节提示（可选）"),
        ToolParam("provider", description="模型 provider（默认取配置）"),
    ],
))

register(ToolSpec(
    name="layer_split",
    label="拆层（主体/背景）",
    description="分离主体透明层与重建背景层，写入图层文档供画布独立编辑。",
    handler=_layer_split,
    category="retouch",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("prompt", description="背景重建描述"),
        ToolParam("expand", type="int", default=1, description="主体边缘外扩 px"),
        ToolParam("feather", type="int", default=1, description="主体边缘羽化 px"),
        ToolParam("provider", description="模型 provider（默认取配置）"),
        ToolParam("seed", type="int", description="随机种子"),
    ],
))

register(ToolSpec(
    name="brush",
    label="笔刷绘制",
    description="按折线笔刷涂抹颜色或擦除为透明，原图未触及像素不变。",
    handler=_brush,
    category="retouch",
    queued=False,
    params=[
        ToolParam("strokes", type="strokes", description="笔画折线 [[[x,y], ...], ...]"),
        ToolParam("color", default="#FFFFFF", description="HEX 颜色 #RGB/#RRGGBB"),
        ToolParam("radius", type="int", default=3, description="笔刷半径 px（1~64）"),
        ToolParam("erase", type="bool", default=False, description="true=擦除为透明"),
    ],
))

register(ToolSpec(
    name="text_to_image",
    label="文生图 / 营销图",
    description="按文本描述生成商品主图或营销图，无需源图。",
    handler=_text_to_image,
    category="generate",
    queued=True,
    cost_tier="premium",
    params=[
        ToolParam("prompt", description="生成描述（如『白色背景的运动鞋主图』）"),
        ToolParam("negative_prompt", description="不希望出现的元素"),
        ToolParam("seed", type="int", description="随机种子，保证可复现"),
        ToolParam("width", type="int", default=1024, description="输出宽"),
        ToolParam("height", type="int", default=1024, description="输出高"),
        ToolParam("provider", description="模型 provider（默认取配置）"),
    ],
))
