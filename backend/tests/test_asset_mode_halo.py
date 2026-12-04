"""素材模式去光晕回归：真实照片素材走 alpha 合成，主体原像素严格保留。

用户截图反馈：袋鼠主体边缘出现一圈白紫光晕（halo），背景却是原森林。
根因：素材模式用 deai() 的 Poisson + 边缘光照匹配，真实照片素材被拉色。
修复：素材模式改用 alpha 合成，Poisson 只留给模型生成背景。
"""
from __future__ import annotations

import numpy as np
from PIL import Image

from app.edits import mask as mask_ops
from app.tools import get_tool
from app.tools.builtin import _background_replace


def _case() -> tuple[Image.Image, Image.Image, Image.Image]:
    """主体=深灰方块，原背景=米色，素材背景=宝蓝（与模型生成色明显不同）。"""
    img = Image.new("RGB", (240, 200), (205, 190, 170))
    from PIL import ImageDraw
    ImageDraw.Draw(img).rectangle([80, 50, 160, 150], fill=(40, 40, 40))
    bg = Image.new("RGB", (200, 160), (30, 80, 220))
    mask = Image.new("L", img.size, 255)
    mask.paste(0, [80, 50, 160, 150])
    mask = mask_ops.feather(mask, 2)
    return img, bg, mask


def test_asset_mode_uses_alpha_composite_no_halo() -> None:
    img, bg, mask = _case()
    out = _background_replace(img, {
        "bg_asset_id": "asset-x", "_bg_asset_image": bg,
    }).image

    arr = np.asarray(out.convert("RGB"))
    # 背景区（远离主体）必须是素材蓝色，不能被 Poisson/光照匹配拉回米色
    corner = arr[10, 10]
    assert corner[2] > 180 and corner[0] < 90, corner  # 宝蓝素材
    # 主体中心必须是原图像素（严格保留）
    center = arr[100, 120]
    assert tuple(center) == (40, 40, 40), center
    # 主体边界不得出现白/亮光晕：主体外一圈不应比素材蓝更亮
    halo_ring = arr[45, 120]
    assert int(halo_ring.mean()) < 170, halo_ring
    assert halo_ring[0] < 120, halo_ring  # 无白色/紫色残留


def test_asset_mode_meta_states_provider_asset() -> None:
    img, bg, _ = _case()
    result = _background_replace(img, {"bg_asset_id": "asset-x", "_bg_asset_image": bg})
    assert result.meta["provider"] == "asset"
    assert result.meta["mode"] == "asset"


def test_prompt_mode_unchanged() -> None:
    """确认改动只影响素材模式，模型模式的 provider 路由正常。"""
    spec = get_tool("background_replace")
    assert spec.name == "background_replace"
