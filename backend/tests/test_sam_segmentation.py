"""sam-segmentation 契约回归：自动分割 / 点选 / 降级 / 强制开关。"""
from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image

from app.core import config
from app.edits import segment


def _img() -> Image.Image:
    im = Image.new("RGB", (120, 120), (10, 10, 10))  # 深色背景
    for x in range(35, 85):
        for y in range(35, 85):
            im.putpixel((x, y), (200, 30, 30))  # 红色主体
    return im


@pytest.fixture
def force_corner(monkeypatch):
    monkeypatch.setattr(config.get_settings(), "matting_provider", "corner")
    yield
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")


def test_s1_auto_mask_uses_rembg_alpha(monkeypatch) -> None:
    """@s1：rembg alpha 定义主体，主体内=0，主体外=255。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")

    def fake_alpha(img: Image.Image) -> Image.Image:
        a = Image.new("L", img.size, 0)
        for x in range(35, 85):
            for y in range(35, 85):
                a.putpixel((x, y), 255)
        return a

    monkeypatch.setattr(segment, "_rembg_alpha", fake_alpha)
    mask = segment.auto_background_mask(_img())
    arr = np.asarray(mask)
    assert arr[60, 60] == 0
    assert arr[5, 5] == 255


def test_s2_point_mask_uses_sam(monkeypatch) -> None:
    """@s2：SAM 主体 mask → 前景点保留主体(0)，背景点重绘主体(255)。"""
    calls: list = []

    def fake_decode(embedding, points) -> Image.Image:
        calls.append(list(points))
        m = Image.new("L", (120, 120), 0)
        for x in range(35, 85):
            for y in range(35, 85):
                m.putpixel((x, y), 255)
        return m

    monkeypatch.setattr(segment, "_sam_embedding", lambda img: {})
    monkeypatch.setattr(segment, "_sam_decode", fake_decode)
    m1 = np.asarray(segment._sam_point_mask(_img(), [(60, 60, 1)]))
    assert m1[60, 60] == 0 and m1[5, 5] == 255
    assert len(calls) == 1

    m0 = np.asarray(segment._sam_point_mask(_img(), [(60, 60, 0)]))
    assert m0[60, 60] == 255 and m0[5, 5] == 0


def test_s3_corner_forces_heuristic(monkeypatch, force_corner) -> None:
    """@s3：corner 模式不调用 rembg。"""
    def boom(*args, **kwargs):
        raise AssertionError("corner 模式不应加载模型")

    monkeypatch.setattr(segment, "_rembg_alpha", boom)
    monkeypatch.setattr(segment, "_sam_point_mask", boom)
    m = np.asarray(segment.auto_background_mask(_img()))
    assert m[60, 60] == 0 and m[5, 5] == 255


def test_s4_auto_degrades_on_model_error(monkeypatch) -> None:
    """@s4：auto 异常回退启发式，不抛错。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")

    def boom(*args, **kwargs):
        raise RuntimeError("model unavailable")

    monkeypatch.setattr(segment, "_rembg_alpha", boom)
    m = np.asarray(segment.auto_background_mask(_img()))
    assert m[60, 60] == 0 and m[5, 5] == 255


def test_s4_rembg_strict_raises(monkeypatch) -> None:
    """@s4：rembg 严格模式显式报错，不静默降级。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")

    def boom(*args, **kwargs):
        raise RuntimeError("model unavailable")

    monkeypatch.setattr(segment, "_rembg_alpha", boom)
    with pytest.raises(RuntimeError, match="model unavailable"):
        segment.auto_background_mask(_img())


def test_b1_embedding_cache_reused(monkeypatch) -> None:
    """@b1：同一张图的 SAM encoder 只跑一次。"""
    calls: list[int] = []

    def fake_encode(img: Image.Image, session) -> dict:
        calls.append(1)
        return {"image_embedding": None, "original_size": (120, 120),
                "transform_matrix": np.eye(3), "input_size": (684, 1024)}

    monkeypatch.setattr(segment, "_encode", fake_encode)
    monkeypatch.setattr(segment, "_sam_session", lambda: object())
    im = _img()
    try:
        segment._sam_embedding(im)
        segment._sam_embedding(im)
        assert len(calls) == 1
    finally:
        segment._embeddings.clear()  # 不把假 embedding 留给后续用例


def test_s2_point_mask_public_dispatch(monkeypatch) -> None:
    """@s2/@b3：公共 point_mask 走 SAM 分支，像素坐标 (x,y,label) 原样透传。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "auto")
    seen: list[list[tuple[int, int, int]]] = []

    def fake_decode(embedding, points) -> Image.Image:
        seen.append(list(points))
        m = Image.new("L", (120, 120), 0)
        for x in range(35, 85):
            for y in range(35, 85):
                m.putpixel((x, y), 255)
        return m

    monkeypatch.setattr(segment, "_sam_embedding", lambda img: {})
    monkeypatch.setattr(segment, "_sam_decode", fake_decode)
    mask = segment.point_mask(_img(), [(60, 60, 1)])
    assert seen == [[(60, 60, 1)]]
    arr = np.asarray(mask)
    assert arr[60, 60] == 0 and arr[5, 5] == 255  # 前景点保留主体


def test_b7_empty_points_means_no_redraw() -> None:
    """@b7：空点集返回全 0（不重绘任何像素），不抛错。"""
    arr = np.asarray(segment.point_mask(_img(), []))
    assert arr.max() == 0


def test_b2_module_import_without_rembg() -> None:
    """@b2：模块导入不硬依赖 rembg（lazy import，未装模型也能起服务）。"""
    import importlib

    import app.edits.segment as mod

    importlib.reload(mod)
    assert hasattr(mod, "auto_background_mask")


def test_b4_sam_session_failure_is_cached(monkeypatch) -> None:
    """@b4：SAM 模型加载失败后不重复尝试下载（避免每次请求卡在网络）。"""
    calls: list[int] = []
    monkeypatch.setattr(segment, "_sam", None)
    monkeypatch.setattr(segment, "_sam_failed", False)

    def boom(*args, **kwargs):
        calls.append(1)
        raise ConnectionError("model download timeout")

    monkeypatch.setattr("rembg.session_factory.new_session", boom)
    for _ in range(2):
        try:
            segment._sam_session()
        except ConnectionError:
            pass
    assert len(calls) == 1
    assert segment._sam_failed is True
    monkeypatch.setattr(segment, "_sam_failed", False)


def test_b6_invalid_matting_provider_rejected() -> None:
    """@b6：非法分割模式启动即失败，不静默降级。"""
    import pytest

    from app.core.config import Settings

    with pytest.raises(ValueError, match="matting_provider"):
        Settings(matting_provider="RemBG")


def test_b5_rembg_session_failure_is_cached(monkeypatch) -> None:
    """@b5：rembg 会话加载失败后不重复持锁下载（并发 DoS 防护）。"""
    calls: list[int] = []
    orig_session, orig_failed = segment._rembg_sess, segment._rembg_failed
    segment._rembg_sess, segment._rembg_failed = None, False

    def boom(*args, **kwargs):
        calls.append(1)
        raise ConnectionError("model download timeout")

    monkeypatch.setattr("rembg.new_session", boom, raising=False)
    try:
        for _ in range(2):
            try:
                segment._rembg_session()
            except ConnectionError:
                pass
        assert len(calls) == 1
        assert segment._rembg_failed is True
    finally:
        segment._rembg_sess, segment._rembg_failed = orig_session, orig_failed
