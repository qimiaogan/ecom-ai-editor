"""电商投放尺寸（自研）。

与主流平台投放规格对齐，生成时直接出目标尺寸，避免事后重采样损失清晰度。
"""
from __future__ import annotations

import enum


class Ratio(enum.StrEnum):
    SQUARE = "1:1"
    PORTRAIT_3_4 = "3:4"
    PORTRAIT_4_5 = "4:5"
    VERTICAL_9_16 = "9:16"
    LANDSCAPE_16_9 = "16:9"


SIZES: dict[Ratio, tuple[int, int]] = {
    Ratio.SQUARE: (1080, 1080),
    Ratio.PORTRAIT_3_4: (1080, 1440),
    Ratio.PORTRAIT_4_5: (1080, 1350),
    Ratio.VERTICAL_9_16: (1080, 1920),
    Ratio.LANDSCAPE_16_9: (1920, 1080),
}

# 电商常用交付档：主图方图 + 详情竖图 + 短视频/直播竖版
DELIVERY_RATIOS: tuple[Ratio, ...] = (
    Ratio.SQUARE,
    Ratio.PORTRAIT_4_5,
    Ratio.VERTICAL_9_16,
)


def size_of(ratio: Ratio | str) -> tuple[int, int]:
    return SIZES[Ratio(ratio)]


def parse_many(values: list[str] | None) -> list[Ratio]:
    if not values:
        return list(DELIVERY_RATIOS)
    return [Ratio(v) for v in values]
