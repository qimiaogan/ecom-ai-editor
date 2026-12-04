"""P0-4 边缘精修契约：erode 收缩背景 mask 保护主体边缘。"""
from __future__ import annotations

import numpy as np
from PIL import Image

from app.edits import mask as mask_ops
from app.tools import builtin
from app.tools.builtin import _background_replace


def test_erode_shrinks_mask() -> None:
    m = Image.new("L", (100, 100), 255)
    m.paste(0, (40, 40, 60, 60))
    out = mask_ops.erode(m, 2)
    a, b = np.asarray(m), np.asarray(out)
    assert (b >= 128).sum() < (a >= 128).sum()


def test_erode_zero_is_noop() -> None:
    m = Image.new("L", (100, 100), 255)
    assert np.array_equal(np.asarray(mask_ops.erode(m, 0)), np.asarray(m))


def test_build_mask_applies_expand_then_erode_then_feather() -> None:
    """@e3 参数顺序：expand 扩背景 → erode 收背景 → feather 羽化。"""
    img = Image.new("RGB", (100, 100), (200, 180, 160))
    base = builtin._build_mask(img, {})
    expanded = builtin._build_mask(img, {"expand": 3})
    eroded = builtin._build_mask(img, {"erode": 3})
    assert np.asarray(expanded).sum() > np.asarray(base).sum()
    assert np.asarray(eroded).sum() < np.asarray(base).sum()


def test_erode_protects_subject_edge_in_solid_mode() -> None:
    """@e4 erode 后主体边缘像素保留，不被背景色替换。"""
    img = Image.new("RGB", (120, 120), (180, 170, 160))
    m = Image.new("L", (120, 120), 255)
    m.paste(0, (40, 40, 80, 80))
    original = builtin._build_mask
    builtin._build_mask = lambda image, p: m
    try:
        out = _background_replace(img, {"solid_color": "#FF0000", "erode": 4}).image
    finally:
        builtin._build_mask = original
    arr = np.asarray(out.convert("RGB"))
    # 主体中心保持原色
    assert tuple(arr[60, 60]) == (180, 170, 160)
    # 远背景是红色
    assert tuple(arr[10, 10]) == (255, 0, 0)
