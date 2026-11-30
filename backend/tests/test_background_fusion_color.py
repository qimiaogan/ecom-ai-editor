"""回归：换背景不得把新背景光照回匹配成原图颜色（电商白底主图）。"""
from __future__ import annotations

from PIL import Image

from app.edits.segment import auto_background_mask
from app.edits.fusion import deai


def _sample() -> Image.Image:
    img = Image.new("RGB", (240, 240), (18, 22, 38))  # 深色原背景
    for x in range(70, 175):
        for y in range(50, 190):
            img.putpixel((x, y), (60, 70, 90))  # 主体
    return img


def test_new_white_background_stays_white() -> None:
    src = _sample()
    mask = auto_background_mask(src)
    white = Image.new("RGB", src.size, (255, 255, 255))
    out = deai(src, white, mask)  # 走真实默认参数 lighting=1.0 / grain=0.6
    corner = out.getpixel((5, 5))
    assert min(corner) >= 200, f"新背景被回匹配成 {corner}"


def test_subject_pixels_are_preserved() -> None:
    src = _sample()
    mask = auto_background_mask(src)
    white = Image.new("RGB", src.size, (255, 255, 255))
    out = deai(src, white, mask)
    r, g, b = out.getpixel((120, 120))
    assert abs(r - 60) < 30 and abs(g - 70) < 30 and abs(b - 90) < 30, "主体像素被破坏"
