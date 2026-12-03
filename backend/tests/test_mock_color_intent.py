"""Mock provider 颜色语义回归：演示模式也要尊重 prompt 里的颜色词。

用户反馈：prompt「换成红色」在演示模式下得到蓝色背景（md5(prompt) 恰好取到蓝色）。
mock 虽不调用真实模型，但颜色词必须映射正确，否则演示结果直接误导用户。
"""
from __future__ import annotations

from PIL import Image

from app.edits import fusion
from app.providers.base import FillRequest, GenerateRequest
from app.providers.mock import MockProvider


def _request(prompt: str) -> FillRequest:
    img = Image.new("RGB", (40, 40), (0, 0, 0))
    mask = Image.new("L", (40, 40), 0)
    mask.paste(255, (10, 10, 30, 30))
    return FillRequest(image=img, mask=mask, prompt=prompt)


def _region_color(image: Image.Image) -> tuple[int, int, int]:
    return image.getpixel((20, 20))[:3]


def test_red_prompt_fills_red_not_hash_color() -> None:
    color = _region_color(MockProvider().fill(_request("换成红色")).image)
    assert color[0] > 180 and color[1] < 90 and color[2] < 90, color


def test_english_color_and_variants() -> None:
    for prompt in ("background: red", "纯红底", "正红色背景"):
        color = _region_color(MockProvider().fill(_request(prompt)).image)
        assert color[0] > 180 and color[1] < 90 and color[2] < 90, (prompt, color)


def test_other_common_colors() -> None:
    cases = {
        "换成蓝色": lambda c: c[2] > 180 and c[0] < 90,
        "换成绿色": lambda c: c[1] > 120 and c[0] < 120,
        "换成白色": lambda c: all(v > 220 for v in c),
        "换成黑色": lambda c: all(v < 60 for v in c),
        "换成黄色": lambda c: c[0] > 180 and c[1] > 180 and c[2] < 100,
    }
    for prompt, check in cases.items():
        color = _region_color(MockProvider().fill(_request(prompt)).image)
        assert check(color), (prompt, color)


def test_no_color_word_still_deterministic_hash() -> None:
    p = _request("随便来一张")
    first = _region_color(MockProvider().fill(p).image)
    second = _region_color(MockProvider().fill(p).image)
    assert first == second


def test_generate_honors_color_word() -> None:
    img = MockProvider().generate(GenerateRequest(prompt="白底运动鞋主图", width=8, height=8)).image
    assert all(v > 220 for v in img.getpixel((4, 4))[:3])


def test_poisson_fusion_keeps_solid_color() -> None:
    """纯色背景经 deai 融合后不得被 seamlessClone 拉回原图色（用户「红变蓝」回归）。"""
    base = Image.new("RGB", (120, 120), (120, 90, 60))
    mask = Image.new("L", (120, 120), 0)
    mask.paste(255, (0, 0, 120, 50))
    generated = MockProvider().fill(FillRequest(image=base, mask=mask, prompt="换成红色")).image
    out = fusion.deai(base, generated, mask)
    color = out.getpixel((60, 20))[:3]
    assert color[0] > 180 and color[1] < 90 and color[2] < 90, color
    # 主体区保持原图像素
    assert out.getpixel((60, 90))[:3] == (120, 90, 60)
