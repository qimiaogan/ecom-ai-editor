"""选区(mask)算子（自研实现）。

约定：mask 为单通道 L 图，255=重绘区域，0=保留区域。
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def normalize(mask: Image.Image) -> Image.Image:
    """归一化为 0/255 二值 mask。"""
    m = mask.convert("L")
    arr = np.asarray(m)
    return Image.fromarray(np.where(arr >= 128, 255, 0).astype(np.uint8), "L")


def from_rect(size: tuple[int, int], box: tuple[int, int, int, int]) -> Image.Image:
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rectangle(box, fill=255)
    return m


def paint_strokes(
    mask: Image.Image,
    strokes: list[tuple[int, int, int, int]],
) -> Image.Image:
    """笔刷微调：strokes = [(x, y, radius, value), ...]，value 为 255(重绘)/0(保留)。"""
    m = mask.convert("L").copy()
    d = ImageDraw.Draw(m)
    for x, y, r, v in strokes:
        d.ellipse([x - r, y - r, x + r, y + r], fill=int(v))
    return m


def feather(mask: Image.Image, radius: int = 4) -> Image.Image:
    """边缘羽化，避免硬边接缝。"""
    if radius <= 0:
        return mask
    return mask.filter(ImageFilter.GaussianBlur(radius))


def dilate(mask: Image.Image, radius: int = 3) -> Image.Image:
    """扩大选区（MaxFilter），常用于抠图后向外扩一圈防止留白边。"""
    if radius <= 0:
        return mask
    return mask.filter(ImageFilter.MaxFilter(2 * radius + 1))


def erode(mask: Image.Image, radius: int = 3) -> Image.Image:
    """收缩选区（MinFilter）：背景 mask 收缩 = 保护主体边缘不被替换。"""
    if radius <= 0:
        return mask
    return mask.filter(ImageFilter.MinFilter(2 * radius + 1))


def bbox_of(mask: Image.Image) -> tuple[int, int, int, int] | None:
    arr = np.asarray(mask.convert("L"))
    ys, xs = np.where(arr >= 128)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def coverage(mask: Image.Image) -> float:
    arr = np.asarray(mask.convert("L"))
    return float((arr >= 128).mean())
