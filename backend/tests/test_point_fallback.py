"""点选兜底回归：SAM 不可用时不退回纯圆形，改用 GrabCut 按种子分割。"""
from __future__ import annotations

import os

import numpy as np
import pytest
from PIL import Image

from app.core import config
from app.edits import segment


def _img() -> Image.Image:
    im = Image.new("RGB", (120, 120), (255, 255, 255))
    for x in range(40, 80):
        for y in range(40, 80):
            im.putpixel((x, y), (220, 30, 30))
    return im


def _no_sam(*args):
    raise RuntimeError("no sam")


def test_sam_failure_uses_grabcut(monkeypatch) -> None:
    """@s1：SAM 失败 → GrabCut 用点种子分割，而非整片圆形近似。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")
    monkeypatch.setattr(segment, "_sam_point_mask", _no_sam)
    calls: list[int] = []
    original = segment._grabcut_point_mask

    def fake_grabcut(img, points):
        calls.append(1)
        return original(img, points)

    monkeypatch.setattr(segment, "_grabcut_point_mask", fake_grabcut)
    mask = np.asarray(segment.point_mask(_img(), [(10, 10, 0), (60, 60, 1)]))
    assert len(calls) == 1
    assert mask[10, 10] == 255  # 背景种子 → 重绘
    assert mask[60, 60] == 0    # 前景种子 → 保留


def test_grabcut_failure_falls_back_to_circle(monkeypatch) -> None:
    """@b1：GrabCut 也失败时仍保留原圆形近似，不抛错。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")
    monkeypatch.setattr(segment, "_sam_point_mask", _no_sam)

    def boom(*args):
        raise RuntimeError("grabcut failed")

    monkeypatch.setattr(segment, "_grabcut_point_mask", boom)
    mask = np.asarray(segment.point_mask(_img(), [(10, 10, 0)]))
    assert mask[10, 10] == 255


def test_grabcut_only_foreground_seed_does_not_crash() -> None:
    """@b3：仅前景点（最常见用法）必须自动补背景种子，不抛 GrabCut 断言。"""
    mask = np.asarray(segment._grabcut_point_mask(_img(), [(60, 60, 1)]))
    assert mask[60, 60] == 0   # 主体保留
    assert mask[5, 5] == 255   # 背景重绘


def test_grabcut_multiple_and_out_of_bounds_foreground() -> None:
    """@b4：多个前景点 / 越界点不得让 GrabCut 崩溃。"""
    for pts in ([(50, 50, 1), (70, 70, 1)], [(-10, -10, 1), (60, 60, 1)]):
        mask = np.asarray(segment._grabcut_point_mask(_img(), pts))
        assert mask[60, 60] == 0


def test_background_first_then_foreground_preserves_subject(monkeypatch) -> None:
    """@s2：先点背景后点主体时，以最新点为准，主体必须保留（不被误重绘）。"""
    monkeypatch.setattr(segment, "_sam_embedding", lambda img: {})

    def fake_decode(embedding, points):
        m = Image.new("L", (120, 120), 0)
        for x in range(40, 80):
            for y in range(40, 80):
                m.putpixel((x, y), 255)
        return m

    monkeypatch.setattr(segment, "_sam_decode", fake_decode)
    mask = np.asarray(segment._sam_point_mask(_img(), [(10, 10, 0), (60, 60, 1)]))
    assert mask[60, 60] == 0  # 主体保留
    assert mask[10, 10] == 255  # 背景重绘


@pytest.mark.skipif(os.getenv("RUN_SAM_REAL") != "1", reason="需本地已缓存 SAM 权重（约 112MB）")
def test_real_sam_point_mask_selects_clicked_object(monkeypatch) -> None:
    """真机门禁（opt-in）：真实 SAM 权重下，背景点重绘、主体点保留。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")
    img = Image.new("RGB", (240, 240), (250, 250, 250))
    for x in range(80, 160):
        for y in range(80, 160):
            img.putpixel((x, y), (20, 30, 40))
    mask = np.asarray(segment.point_mask(img, [(10, 10, 0), (120, 120, 1)]))
    assert segment._sam_failed is False  # 必须真的跑过 SAM，而非静默降级
    assert mask[10, 10] == 255
    assert mask[120, 120] == 0


def test_strict_rembg_point_still_raises(monkeypatch) -> None:
    """@b2：rembg 严格模式不静默降级到 GrabCut 或圆形。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")
    monkeypatch.setattr(segment, "_sam_point_mask", _no_sam)
    try:
        segment.point_mask(_img(), [(10, 10, 0)])
    except RuntimeError as e:
        assert "no sam" in str(e)
    else:
        raise AssertionError("严格模式必须抛错")
