"""画布基础工具契约：裁剪 / 水平翻转 / 垂直翻转（本地像素变换，不调模型）。"""
from __future__ import annotations

from PIL import Image

from app.tools import get_tool


def _img() -> Image.Image:
    im = Image.new("RGB", (100, 80), (255, 255, 255))
    for x in range(10, 30):
        for y in range(10, 20):
            im.putpixel((x, y), (255, 0, 0))  # 左上角红块
    return im


def test_flip_horizontal() -> None:
    out = get_tool("flip_horizontal").handler(_img(), {}).image
    assert out.getpixel((85, 15)) == (255, 0, 0)  # 红块移到右侧
    assert out.getpixel((15, 15)) == (255, 255, 255)


def test_flip_vertical() -> None:
    out = get_tool("flip_vertical").handler(_img(), {}).image
    assert out.getpixel((15, 69)) == (255, 0, 0)  # 红块移到底部
    assert out.getpixel((15, 15)) == (255, 255, 255)


def test_crop_box() -> None:
    out = get_tool("crop").handler(_img(), {"box": [10, 10, 40, 30]}).image
    assert out.size == (30, 20)
    assert out.getpixel((0, 0)) == (255, 0, 0)


def test_crop_missing_box_is_noop() -> None:
    out = get_tool("crop").handler(_img(), {}).image
    assert out.size == (100, 80)


def test_rotate_90_clockwise() -> None:
    """顺时针 90°：100x80 -> 80x100，左上红块移到右上。"""
    out = get_tool("rotate_90").handler(_img(), {}).image
    assert out.size == (80, 100)
    assert out.getpixel((69, 15)) == (255, 0, 0)  # 原 (x=15,y=15) -> (79-15, 15)=(64,15) 区域
    assert out.getpixel((15, 85)) == (255, 255, 255)


def test_rotate_90_counterclockwise() -> None:
    out = get_tool("rotate_90").handler(_img(), {"direction": "ccw"}).image
    assert out.size == (80, 100)
    # 原红块 (x:10-29, y:10-19) ccw 后 -> 新图 (x:10-19, y:70-89) 左下区域
    assert out.getpixel((15, 80)) == (255, 0, 0)
    assert out.getpixel((69, 15)) == (255, 255, 255)


def test_upscale_doubles_size() -> None:
    out = get_tool("upscale").handler(_img(), {"scale": 2}).image
    assert out.size == (200, 160)
    # 放大后红块区域仍在左上四分之一
    assert out.getpixel((30, 25)) == (255, 0, 0)


def test_upscale_default_is_noop() -> None:
    out = get_tool("upscale").handler(_img(), {}).image
    assert out.size == (100, 80)


def test_upscale_clamps_scale_to_safe_range() -> None:
    out = get_tool("upscale").handler(_img(), {"scale": 99}).image
    assert out.size == (400, 320)  # 上限 4x


def test_upscale_with_sharpen() -> None:
    """真机暴露：sharpen=True 曾因 PIL ImageFilter 引用错误抛 AttributeError(502)。"""
    out = get_tool("upscale").handler(_img(), {"scale": 2, "sharpen": True}).image
    assert out.size == (200, 160)
    assert out.getpixel((30, 25)) == (255, 0, 0)
