"""P0 增强工具契约：扩图 / 真模型超分 / 拆层 / 独立笔刷。

来源：TASKS.md 待办 30/31/32/33。测试先于实现，永久保留。
"""
from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image

from app.tools import get_tool


def _img() -> Image.Image:
    im = Image.new("RGB", (100, 80), (120, 80, 40))
    for x in range(10, 30):
        for y in range(10, 20):
            im.putpixel((x, y), (255, 0, 0))  # 左上红块，验证原像素保留
    return im


# ───────────── 30 outpaint ─────────────
def test_outpaint_expands_canvas_and_preserves_original_pixels() -> None:
    res = get_tool("outpaint").handler(_img(), {
        "direction": "right", "ratio": 0.5, "prompt": "红色背景", "provider": "mock",
    })
    assert res.image.size == (150, 80)  # 右侧扩 50px
    # 原图区域严格保留
    arr = np.asarray(res.image.convert("RGB"))
    assert tuple(arr[15, 15]) == (255, 0, 0)
    assert tuple(arr[70, 90]) == (120, 80, 40)
    # 扩展区由 provider 重绘（mock 按 prompt 语义取红色）
    assert tuple(arr[40, 120])[0] > 180


def test_outpaint_expands_all_directions() -> None:
    res = get_tool("outpaint").handler(_img(), {"direction": "all", "ratio": 0.25, "provider": "mock"})
    assert res.image.size == (150, 120)  # 每边扩 25px/20px


def test_outpaint_rejects_invalid_ratio() -> None:
    with pytest.raises(ValueError, match="ratio"):
        get_tool("outpaint").handler(_img(), {"ratio": 5, "provider": "mock"})


def test_outpaint_rejects_invalid_direction() -> None:
    with pytest.raises(ValueError, match="direction"):
        get_tool("outpaint").handler(_img(), {"direction": "diagonal", "provider": "mock"})


# ───────────── 31 upscale premium ─────────────
def test_upscale_pro_uses_provider_and_doubles_size() -> None:
    res = get_tool("upscale_pro").handler(_img(), {"scale": 2, "provider": "mock"})
    assert res.image.size == (200, 160)
    assert res.meta["provider"] == "mock"
    assert res.meta["size"] == [200, 160]


def test_upscale_pro_clamps_scale_to_safe_range() -> None:
    res = get_tool("upscale_pro").handler(_img(), {"scale": 99, "provider": "mock"})
    assert res.image.size == (400, 320)  # 上限 4x，防像素爆炸


def test_dashscope_upscale_calls_fill_at_target_size(monkeypatch) -> None:
    """真模型档：先在目标尺寸画布上以全图 mask 调 fill，不静默用 Lanczos 冒充。"""
    from app.core.config import get_settings
    from app.providers.base import FillResult
    from app.providers.dashscope import DashScopeProvider

    monkeypatch.setattr(get_settings(), "dashscope_api_key", "dummy-key")
    seen: dict[str, object] = {}

    def fake_fill(self, req):
        seen["size"] = req.image.size
        seen["prompt"] = req.prompt
        seen["mask_mean"] = float(np.asarray(req.mask.convert("L")).mean())
        return FillResult(image=req.image, provider="dashscope")

    monkeypatch.setattr(DashScopeProvider, "fill", fake_fill)
    out = DashScopeProvider().upscale(Image.new("RGB", (100, 80), (10, 20, 30)), 2)
    assert out.size == (200, 160)
    assert seen["size"] == (200, 160)
    assert seen["mask_mean"] == 255.0
    assert "清晰" in str(seen["prompt"])


# ───────────── 32 layer_split ─────────────
def test_layer_split_outputs_subject_and_background() -> None:
    res = get_tool("layer_split").handler(_img(), {"provider": "mock"})
    assert "subject" in res.assets and "background" in res.assets
    subject = res.assets["subject"]
    background = res.assets["background"]
    assert subject.mode == "RGBA"
    assert subject.size == background.size == _img().size
    alpha = np.asarray(subject.split()[-1])
    assert alpha.min() == 0 and alpha.max() == 255  # 主体不透明、背景透明
    # 契约：主体选区之外的背景像素严格保留原图（分割模型结果不作为断言前提）
    orig = np.asarray(_img().convert("RGB"))
    bg = np.asarray(background.convert("RGB"))
    keep = alpha == 0
    assert keep.any() and np.array_equal(bg[keep], orig[keep])


def test_layer_split_route_persists_two_layers(client, auth_headers, sample_image_bytes) -> None:
    up = client.post("/api/images/upload", headers=auth_headers,
                     files={"file": ("split.png", sample_image_bytes, "image/png")})
    assert up.status_code == 200
    image_id = up.json()["image_id"]
    run = client.post("/api/tools/layer_split/run", headers=auth_headers,
                      json={"image_id": image_id, "params": {"provider": "mock"}})
    assert run.status_code == 200
    meta = run.json()["meta"]
    assert meta.get("subject_result_id") and meta.get("background_result_id")
    doc = client.get("/api/layers/doc", headers=auth_headers, params={"image_id": image_id}).json()
    ids = {layer["id"] for layer in doc["layers"]}
    assert meta["subject_result_id"] in ids
    assert meta["background_result_id"] in ids


# ───────────── 33 brush ─────────────
def test_brush_paints_stroke_with_color() -> None:
    res = get_tool("brush").handler(_img(), {
        "strokes": [[[10, 15], [30, 15]]], "color": "#00FF00", "radius": 3, "provider": "mock",
    })
    arr = np.asarray(res.image.convert("RGB"))
    assert tuple(arr[15, 20]) == (0, 255, 0)  # 笔画中部连续覆盖
    assert tuple(arr[70, 90]) == (120, 80, 40)  # 未涂抹区域不变


def test_brush_erase_makes_stroke_transparent() -> None:
    res = get_tool("brush").handler(_img(), {
        "strokes": [[[40, 40], [60, 40]]], "radius": 4, "erase": True, "provider": "mock",
    })
    assert res.image.mode == "RGBA"
    alpha = np.asarray(res.image.split()[-1])
    assert alpha[40, 50] == 0
    assert alpha[70, 90] == 255


def test_brush_radius_parameter_controls_stroke_width() -> None:
    thin = get_tool("brush").handler(_img(), {
        "strokes": [[[10, 30], [30, 30]]], "radius": 1, "color": "#00FF00", "provider": "mock",
    })
    wide = get_tool("brush").handler(_img(), {
        "strokes": [[[10, 30], [30, 30]]], "radius": 8, "color": "#00FF00", "provider": "mock",
    })
    a = np.asarray(thin.image.convert("RGB"))
    b = np.asarray(wide.image.convert("RGB"))
    assert tuple(a[30, 20]) == (0, 255, 0)
    assert tuple(a[38, 20]) == (120, 80, 40)   # 半径 1 未触及
    assert tuple(b[38, 20]) == (0, 255, 0)     # 半径 8 应覆盖
    assert thin.meta["radius"] == 1 and wide.meta["radius"] == 8


def test_brush_rejects_invalid_color() -> None:
    with pytest.raises(ValueError, match="color"):
        get_tool("brush").handler(_img(), {"strokes": [[[10, 10]]], "color": "green"})
