"""去痕工程（自研，产品核心差异化）。

目标：让 AI 重绘区域"焊"进原图，肉眼难辨。三步走：
  1. Poisson 无缝融合（cv2.seamlessClone）—— 消除接缝与边缘断层
  2. 光照/色温匹配 —— 让重绘区与保留区的亮度、色温、对比趋于一致，消除"塑料感"
  3. 颗粒/噪点匹配 —— 让重绘区的质感与真实照片一致，消除"过度平滑"

cv2 缺失时降级为「直接贴回 + 羽化」，保证链路不中断。
"""
from __future__ import annotations

import logging

import numpy as np
from PIL import Image

from app.edits.mask import feather
from app.edits.pixels import to_rgb

logger = logging.getLogger(__name__)


def poisson_blend(
    base: Image.Image,
    patch: Image.Image,
    mask: Image.Image,
    feather_px: int = 3,
) -> Image.Image:
    """把 patch 中 mask 区域无缝融合回 base（产品像素严格来自 base）。"""
    b = to_rgb(base)
    p = to_rgb(patch).resize(b.size)
    m = feather(mask.convert("L").resize(b.size), feather_px)

    arr = np.asarray(m)
    ys, xs = np.where(arr >= 128)
    if len(xs) == 0:
        return b

    # 纯色 patch 短路：seamlessClone 解泊松方程时纯色区梯度为零，会被边界
    # （原图色）整块拉回，导致「换成红色」反而丢色。纯色背景直接贴回，边缘
    # 仍由 feather 提供过渡；真实模型输出有纹理，照常走 Poisson。
    p_arr = np.asarray(p)
    region_pixels = p_arr[arr >= 128]
    if len(region_pixels) and np.all(region_pixels == region_pixels[0]):
        out = np.asarray(b).copy()
        out[arr >= 128] = region_pixels[0]
        # 羽化过渡：用 soft alpha 再混一圈，避免硬边
        soft = np.clip(arr.astype(np.float32) / 255.0, 0, 1)[..., None]
        out = np.asarray(b).astype(np.float32) * (1 - soft) + out.astype(np.float32) * soft
        return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")

    center = (int(xs.mean()), int(ys.mean()))

    try:
        import cv2

        bgr_b = np.asarray(b)[:, :, ::-1].copy()
        bgr_p = np.asarray(p)[:, :, ::-1].copy()
        mk = (arr >= 128).astype(np.uint8) * 255
        out = cv2.seamlessClone(bgr_p, bgr_b, mk, center, cv2.NORMAL_CLONE)
        return Image.fromarray(out[:, :, ::-1], "RGB")
    except Exception:
        # 降级：羽化后线性混合
        fb, fp = np.asarray(b).astype(np.float32), np.asarray(p).astype(np.float32)
        alpha = (arr >= 128).astype(np.float32)[..., None]
        soft = np.clip((arr / 255.0), 0, 1)[..., None]
        out = fb * (1 - soft) + fp * soft
        del alpha
        return Image.fromarray(out.astype(np.uint8), "RGB")


def match_lighting(
    image: Image.Image,
    reference: Image.Image,
    mask: Image.Image,
    strength: float = 1.0,
) -> Image.Image:
    """把 image 中 mask 区域的均值/标准差对齐到 reference 的保留区，消除光照断层。

    做法：在 LAB 空间做一阶矩匹配（均值 + 对比），只作用于 mask 区。
    """
    if strength <= 0:
        return image

    img = to_rgb(image)
    ref = to_rgb(reference)
    m = np.asarray(mask.convert("L").resize(img.size)) >= 128
    if not m.any():
        return img

    a = np.asarray(img).astype(np.float32)
    r = np.asarray(ref.resize(img.size)).astype(np.float32)

    src = a[m]
    dst = r[~m] if (~m).any() else r[m]
    if src.size == 0 or dst.size == 0:
        return img

    s_mean, s_std = src.mean(0), src.std(0) + 1e-6
    d_mean, d_std = dst.mean(0), dst.std(0) + 1e-6

    k = (d_std / s_std) * strength + (1 - strength)
    out = a.copy()
    out[m] = np.clip((src - s_mean) * k + (s_mean * (1 - strength) + d_mean * strength), 0, 255)
    return Image.fromarray(out.astype(np.uint8), "RGB")


def match_grain(
    image: Image.Image,
    reference: Image.Image,
    mask: Image.Image,
    strength: float = 0.6,
) -> Image.Image:
    """给重绘区叠加与原图同量级的高频噪声，消除"AI 过度平滑"。"""
    if strength <= 0:
        return image

    img = to_rgb(image)
    ref = to_rgb(reference).resize(img.size)
    m = np.asarray(mask.convert("L").resize(img.size)) >= 128
    if not m.any():
        return img

    a = np.asarray(img).astype(np.float32)
    r = np.asarray(ref).astype(np.float32)

    # 用原图的高频残差（原图 - 低通）估计颗粒强度，只依赖 PIL
    from PIL import ImageFilter

    low = np.asarray(to_rgb(reference).resize(img.size).filter(ImageFilter.GaussianBlur(1.2)))
    noise_ref = r - low.astype(np.float32)

    grain_std = float(noise_ref[~m].std()) if (~m).any() else float(noise_ref.std())
    if grain_std <= 0.2:
        return img

    rng = np.random.default_rng(seed=20240921)
    noise = rng.normal(0, grain_std * strength, size=a.shape).astype(np.float32)
    out = a.copy()
    out[m] = np.clip(a[m] + noise[m], 0, 255)
    return Image.fromarray(out.astype(np.uint8), "RGB")


def deai(
    base: Image.Image,
    generated: Image.Image,
    mask: Image.Image,
    lighting: float = 1.0,
    grain: float = 0.6,
) -> Image.Image:
    """去痕主入口：融合 → 光照匹配 → 颗粒匹配。

    base      原图（产品像素可信源）
    generated 含新背景的整图
    mask      重绘区域（255）
    """
    fused = poisson_blend(base, generated, mask)
    # 光照/颗粒匹配只消除接缝，不得改变整块新背景的色相（电商白底主图）。
    # 限制在 mask 边缘 8px 过渡带；区域内部保持生成/素材色，原像素区不动。
    try:
        from PIL import ImageFilter

        m = mask.convert("L").resize(base.size)
        inner = m.filter(ImageFilter.MinFilter(17))
        edge_mask = Image.fromarray(
            ((np.asarray(m) >= 128) & (np.asarray(inner) < 128)).astype(np.uint8) * 255
        )
        if np.any(np.asarray(edge_mask)):
            fused = match_lighting(fused, base, edge_mask, strength=lighting)
            fused = match_grain(fused, base, edge_mask, strength=grain)
    except Exception:
        logger.debug("边缘匹配降级：直接使用融合结果", exc_info=True)
    return fused
