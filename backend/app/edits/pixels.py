"""像素级基础算子（自研实现）。

只依赖 PIL / numpy / cv2(lazy)，不引入业务概念，供上层工具组合使用。
"""
from __future__ import annotations

from typing import Literal

import numpy as np
from PIL import Image

FitMode = Literal["cover", "contain"]


def to_rgb(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", img.size, (255, 255, 255))
        img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1])
        return bg
    return img.convert("RGB")


def resize_to(img: Image.Image, size: tuple[int, int], mode: FitMode = "cover") -> Image.Image:
    """cover：短边填满后居中裁切；contain：等比缩放后留白补齐。"""
    tw, th = size
    sw, sh = img.size
    if mode == "contain":
        scale = min(tw / sw, th / sh)
        nw, nh = max(1, int(sw * scale)), max(1, int(sh * scale))
        resized = img.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new("RGB", (tw, th), (255, 255, 255))
        canvas.paste(resized, ((tw - nw) // 2, (th - nh) // 2))
        return canvas
    scale = max(tw / sw, th / sh)
    nw, nh = max(1, int(sw * scale)), max(1, int(sh * scale))
    resized = img.resize((nw, nh), Image.LANCZOS)
    left, top = (nw - tw) // 2, (nh - th) // 2
    return resized.crop((left, top, left + tw, top + th))


def letterbox(img: Image.Image, size: tuple[int, int], fill=(255, 255, 255)) -> Image.Image:
    return resize_to(img, size, mode="contain")


def adjust(
    img: Image.Image,
    brightness: float = 1.0,
    contrast: float = 1.0,
    saturation: float = 1.0,
    temperature: float = 0.0,
) -> Image.Image:
    """经典 PS 式调整：亮度/对比度/饱和度/色温(冷暖偏移)。"""
    rgb = to_rgb(img)
    a = np.asarray(rgb).astype(np.float32) / 255.0

    a = np.clip(a * brightness, 0, 1)
    a = np.clip((a - 0.5) * contrast + 0.5, 0, 1)

    if saturation != 1.0:
        gray = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        a = np.clip(gray[..., None] + (a - gray[..., None]) * saturation, 0, 1)

    if temperature != 0.0:
        # 正值偏暖（R↑ B↓），负值偏冷
        a[..., 0] = np.clip(a[..., 0] + temperature, 0, 1)
        a[..., 2] = np.clip(a[..., 2] - temperature, 0, 1)

    return Image.fromarray((a * 255).astype(np.uint8), "RGB")


def composite_over(base: Image.Image, overlay: Image.Image, mask: Image.Image) -> Image.Image:
    """按 mask(255=用 overlay) 合成两张图。"""
    b = np.asarray(to_rgb(base)).astype(np.float32)
    o = np.asarray(to_rgb(overlay.resize(base.size))).astype(np.float32)
    m = (np.asarray(mask.convert("L").resize(base.size)) >= 128).astype(np.float32)[..., None]
    out = b * (1 - m) + o * m
    return Image.fromarray(out.astype(np.uint8), "RGB")
