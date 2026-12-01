"""图层 × 选区交集：layer_id 决定改哪层，mask 决定改哪块。

隐藏/锁定图层不产生可编辑区域；revision 过期由服务端文档校验。
"""
from __future__ import annotations

from PIL import Image


def intersect_layers(layers: list[dict], edit_mask: Image.Image) -> Image.Image:
    """生产入口：隐藏/锁定的图层从编辑 mask 中剔除。"""
    editable = any(x.get("visible", True) and not x.get("locked", False) for x in layers)
    if editable:
        return edit_mask
    return Image.new("L", edit_mask.size, 0)


def intersect_mask(visible: bool, locked: bool,
                   layer_mask: list[int], edit_mask: list[int]) -> list[int]:
    """返回实际可编辑像素（1=可编辑）。输入按像素一一对应。"""
    if not visible or locked:
        return [0] * len(edit_mask)
    if len(layer_mask) != len(edit_mask):
        raise ValueError("layer_mask 与 edit_mask 尺寸不一致")
    return [1 if (a and b) else 0 for a, b in zip(layer_mask, edit_mask)]
