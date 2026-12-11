"""文字层渲染：跨平台中文字体解析 + 样式绘制。

预览（/api/layers/preview）与导出（/api/layers/composite）共用本模块，
保证画布所见与导出一致。Windows 用系统中文字体，Linux/Docker 用 Noto CJK
（Dockerfile 安装），均缺失时回退 PIL 默认字体，绝不因字体缺失而崩溃。
"""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FontType = ImageFont.FreeTypeFont | ImageFont.ImageFont

# family 关键字 → 优先字体文件名（跨平台候选）
_FAMILY_HINTS: tuple[tuple[tuple[str, ...], tuple[str, ...]], ...] = (
    (("bold", "粗"), ("msyhbd.ttc", "NotoSansCJK-Bold.ttc", "NotoSansCJKsc-Bold.otf")),
    (("微软雅黑", "yahei"), ("msyh.ttc", "msyhbd.ttc")),
    (("黑体", "simhei", "heiti"), ("simhei.ttf", "NotoSansCJK-Regular.ttc")),
    (("宋体", "simsun", "song"), ("simsun.ttc", "simsunb.ttf")),
    (("楷体", "kai"), ("simkai.ttf",)),
    (("harmony", "sc", "noto", "思源"), ("NotoSansCJK-Regular.ttc", "NotoSansCJKsc-Regular.otf")),
)

# 通用候选：任何 family 都能落到可显示中文的字体
_CJK_FALLBACK: tuple[str, ...] = (
    "NotoSansCJK-Regular.ttc", "NotoSansCJKsc-Regular.otf", "NotoSansSC-VF.ttf",
    "msyh.ttc", "simhei.ttf", "simsun.ttc", "Deng.ttf", "WenQuanYiMicroHei.ttf",
)

_FONT_DIRS: tuple[Path, ...] = (
    Path(r"C:\Windows\Fonts"),
    Path("/usr/share/fonts/opentype/noto"),
    Path("/usr/share/fonts/truetype/noto"),
    Path("/usr/share/fonts/truetype/wqy"),
    Path("/usr/share/fonts/opentype/fonts-noto-cjk"),
    Path("/System/Library/Fonts"),
    Path(__file__).resolve().parents[2] / "assets" / "fonts",  # backend/assets/fonts 兜底
)


def _find_font_file(names: tuple[str, ...]) -> str | None:
    """在已知字体目录里按文件名查找，返回首个命中路径。"""
    for directory in _FONT_DIRS:
        if not directory.is_dir():
            continue
        for name in names:
            candidate = directory / name
            if candidate.is_file():
                return str(candidate)
    return None


@lru_cache(maxsize=64)
def _font_path(family: str, weight: str) -> str | None:
    """按 family/weight 解析字体文件路径；未命中返回 None 走默认字体。"""
    family_key = (family or "").lower()
    ordered: list[str] = []
    for keys, candidates in _FAMILY_HINTS:
        if any(k in family_key for k in keys):
            ordered.extend(candidates)
    if weight == "bold":
        ordered.extend(["msyhbd.ttc", "NotoSansCJK-Bold.ttc", "NotoSansCJKsc-Bold.otf", "simsunb.ttf"])
    ordered.extend(_CJK_FALLBACK)
    for name in dict.fromkeys(ordered):  # 去重保序
        path = _find_font_file((name,))
        if path:
            return path
    return None


@lru_cache(maxsize=128)
def resolve_font(family: str, weight: str, size: int) -> FontType:
    """加载可显示中文的字体；size 钳制在 [1, 400]，缺字体时回退默认字体。"""
    safe_size = max(1, min(400, int(size)))
    path = _font_path(family or "", weight or "normal")
    if path:
        try:
            return ImageFont.truetype(path, safe_size)
        except OSError:
            pass
    return ImageFont.load_default()


def text_origin(
    text: str, tile_w: int, x: int, y: int, align: str, font: FontType,
) -> tuple[int, int]:
    """按 align 计算文字在 tile 内的起点 x；超出 tile 宽时钳到 0。"""
    text_w = int(font.getbbox(text)[2]) if text else 0
    if align == "center":
        offset = max(0, (tile_w - text_w) // 2)
    elif align == "right":
        offset = max(0, tile_w - text_w)
    else:
        offset = 0
    return (x + offset, y)


def render_text_tile(
    text: str, tile_w: int, tile_h: int, font: FontType, fill: tuple[int, int, int, int],
    align: str, underline: bool,
) -> Image.Image:
    """把文字画到透明 tile，支持对齐与下划线；坐标相对 tile 左上角。

    字体的 ascent+descent 常大于设计稿给的 tile 高度（如 48px 字配 45px 高），
    此时按实际行高扩展 tile 并让字形垂直居中，避免下缘被裁。调用方需按
    (tile.height - tile_h) // 2 上移粘贴位置，保持视觉中心不变。
    """
    ascent, descent = font.getmetrics()
    # 用实际文本的 bbox 下界（metrics 可能不含撇捺下伸），确保任何字形都不被裁。
    text_bbox = font.getbbox(text) if text else (0, 0, 0, 0)
    ink_h = max(ascent + descent, text_bbox[3] - text_bbox[1]) + 4
    draw_h = max(tile_h, ink_h)
    tile = Image.new("RGBA", (tile_w, draw_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(tile)
    # 基线放在使字形整体在 tile 内垂直居中的位置（bbox 上界可能为负，需一并计入）。
    top = text_bbox[1]
    base_y = max(0, (draw_h - ink_h) // 2) - top
    ox, oy = text_origin(text, tile_w, 0, base_y, align, font)
    draw.text((ox, oy), text, font=font, fill=fill)
    if underline:
        bbox = draw.textbbox((ox, oy), text, font=font)
        line_y = min(draw_h - 1, bbox[3])
        draw.line((ox, line_y, min(tile_w - 1, bbox[2]), line_y), fill=fill, width=max(1, ascent // 12))
    return tile


__all__ = ["resolve_font", "text_origin", "render_text_tile", "FontType"]
