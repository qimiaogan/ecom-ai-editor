"""主体分割 / 选区生成（自研封装）。

真实模式调用 SAM2（点选 / 框选 / 自动），无模型时降级为启发式前景估计，
保证离线链路可跑通。统一返回归一化 mask（255=可重绘）。
"""
from __future__ import annotations

import logging

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


def auto_background_mask(img: Image.Image) -> Image.Image:
    """自动估计背景区域（含主体外的整片区域）。

    真实实现：SAM2 自动掩码 + 取面积最大的背景连通域。
    降级实现：以画面中心矩形为主体，其余为背景（仅供离线/测试）。
    """
    w, h = img.size
    try:
        return _sam_auto(img)
    except Exception as e:  # 模型不可用
        logger.debug("SAM2 不可用，使用启发式选区：%s", e)

    m = np.full((h, w), 255, dtype=np.uint8)
    x0, y0 = int(w * 0.18), int(h * 0.12)
    x1, y1 = int(w * 0.82), int(h * 0.96)
    m[y0:y1, x0:x1] = 0
    return Image.fromarray(m, "L")


def point_mask(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    """点选生成 mask。points = [(x, y, label)]，label: 1=前景(保留) 0=背景(重绘)。"""
    try:
        return _sam_points(img, points)
    except Exception as e:
        logger.debug("SAM2 点选不可用，使用圆形近似：%s", e)

    w, h = img.size
    m = np.zeros((h, w), dtype=np.uint8)
    yy, xx = np.mgrid[0:h, 0:w]
    for x, y, label in points:
        r = min(w, h) * 0.12
        circle = ((xx - x) ** 2 + (yy - y) ** 2) <= r**2
        m[circle] = 0 if label == 1 else 255
    return Image.fromarray(m, "L")


def _sam_auto(img: Image.Image) -> Image.Image:
    """真实 SAM2 调用占位：部署时在此接入 sam2 自动掩码生成器。"""
    raise NotImplementedError("SAM2 未部署")


def _sam_points(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    raise NotImplementedError("SAM2 未部署")
