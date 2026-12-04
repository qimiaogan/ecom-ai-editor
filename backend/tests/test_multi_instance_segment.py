"""多主体分割后处理契约（TASKS.md 38）：u2net 漏掉的第二主体由重叠裁剪补回。"""
from __future__ import annotations

import numpy as np
from PIL import Image

from app.core import config
from app.edits import segment


def _two_subjects() -> Image.Image:
    """深色背景 + 左右两个红色主体（模拟右侧袋鼠被 u2net 当背景）。"""
    im = Image.new("RGB", (120, 120), (10, 10, 10))
    for x0, y0 in ((20, 40), (85, 40)):
        for x in range(x0, x0 + 20):
            for y in range(y0, y0 + 30):
                im.putpixel((x, y), (200, 30, 30))
    return im


def test_overlapping_crops_recover_second_subject(monkeypatch) -> None:
    """整图 alpha 只识别左主体；右半裁剪补回右主体，背景仍可重绘。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")
    monkeypatch.setattr(config.get_settings(), "multi_instance_segment", True)

    def fake_alpha(img: Image.Image) -> Image.Image:
        """整图模型只认左主体；裁剪模型认出画面内所有红色主体。"""
        arr = np.asarray(img.convert("RGB"))
        red = (arr[:, :, 0] > 150) & (arr[:, :, 1] < 80) & (arr[:, :, 2] < 80)
        if img.size == (120, 120):
            red[:, 60:] = False  # 模拟 u2net 漏掉右侧第二主体
        return Image.fromarray((red * 255).astype(np.uint8), "L")

    monkeypatch.setattr(segment, "_rembg_alpha", fake_alpha)
    mask = np.asarray(segment.auto_background_mask(_two_subjects()))
    assert mask[55, 30] == 0   # 左主体保留
    assert mask[55, 95] == 0   # 右主体被补回
    assert mask[5, 5] == 255   # 背景仍为重绘区


def test_crop_false_positive_is_discarded(monkeypatch) -> None:
    """裁剪若把整块背景判为主体（覆盖率>95%），不得污染整图 mask。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")
    monkeypatch.setattr(config.get_settings(), "multi_instance_segment", True)

    def fake_alpha(img: Image.Image) -> Image.Image:
        if img.size == (120, 120):
            a = Image.new("L", img.size, 0)
            for x in range(20, 40):
                for y in range(40, 70):
                    a.putpixel((x, y), 255)
            return a
        return Image.new("L", img.size, 255)  # 裁剪整块误判为主体

    monkeypatch.setattr(segment, "_rembg_alpha", fake_alpha)
    mask = np.asarray(segment.auto_background_mask(_two_subjects()))
    assert mask[5, 5] == 255
    assert mask[55, 30] == 0
    assert mask[55, 95] == 255  # 误判区不并入主体


def test_multi_instance_can_be_disabled(monkeypatch) -> None:
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")
    monkeypatch.setattr(config.get_settings(), "multi_instance_segment", False)
    calls: list[tuple[int, int]] = []

    def fake_alpha(img: Image.Image) -> Image.Image:
        calls.append(img.size)
        return Image.new("L", img.size, 0)

    monkeypatch.setattr(segment, "_rembg_alpha", fake_alpha)
    segment.auto_background_mask(_two_subjects())
    assert calls == [(120, 120)]


def test_crop_failure_does_not_break_primary_segmentation(monkeypatch) -> None:
    """模型在裁剪上失败时保留整图结果，不把分割失败升级为 502。"""
    monkeypatch.setattr(config.get_settings(), "matting_provider", "rembg")
    monkeypatch.setattr(config.get_settings(), "multi_instance_segment", True)

    def fake_alpha(img: Image.Image) -> Image.Image:
        if img.size != (120, 120):
            raise RuntimeError("crop infer failed")
        a = Image.new("L", img.size, 0)
        for x in range(20, 40):
            for y in range(40, 70):
                a.putpixel((x, y), 255)
        return a

    monkeypatch.setattr(segment, "_rembg_alpha", fake_alpha)
    mask = np.asarray(segment.auto_background_mask(_two_subjects()))
    assert mask[55, 30] == 0 and mask[5, 5] == 255
