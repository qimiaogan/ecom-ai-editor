"""P0-1 纯色背景契约测试（docs/specs/solid-background/contract.md）。"""
from __future__ import annotations

import numpy as np
import pytest
from PIL import Image, ImageDraw

from app.edits import mask as mask_ops
from app.tools import builtin
from app.tools.builtin import _background_replace


def _image_and_mask() -> tuple[Image.Image, Image.Image]:
    img = Image.new("RGB", (200, 160), (205, 190, 170))
    ImageDraw.Draw(img).rectangle([70, 40, 130, 120], fill=(40, 40, 40))
    m = Image.new("L", img.size, 255)
    m.paste(0, [70, 40, 130, 120])
    return img, mask_ops.feather(m, 2)


def _call(img: Image.Image, m: Image.Image, **params):
    # 真实 handler 内部调 _build_mask；测试 patch 它注入确定性 mask，不污染生产代码
    original = builtin._build_mask
    builtin._build_mask = lambda image, p: m
    try:
        return _background_replace(img, params)
    finally:
        builtin._build_mask = original


def test_s1_solid_color_replaces_background() -> None:
    """@s1 纯色替换背景，主体逐像素保留。"""
    img, m = _image_and_mask()
    out = _call(img, m, solid_color="#FFFFFF").image.convert("RGB")
    arr = np.asarray(out)
    assert tuple(arr[10, 10]) == (255, 255, 255)
    assert tuple(arr[80, 100]) == (40, 40, 40)


def test_s2_invalid_hex_rejected() -> None:
    """@s2 非法 HEX 报 ValueError，不静默降级。"""
    img, m = _image_and_mask()
    for bad in ("red", "#12G4F5", "#12345", "123456"):
        with pytest.raises(ValueError, match="HEX"):
            _call(img, m, solid_color=bad)


def test_s3_solid_wins_over_asset() -> None:
    """@s3 solid 与素材互斥时 solid 优先，不读素材。"""
    img, m = _image_and_mask()
    bg = Image.new("RGB", (100, 100), (30, 80, 220))
    result = _call(img, m, solid_color="#FF0000", bg_asset_id="x", _bg_asset_image=bg)
    arr = np.asarray(result.image.convert("RGB"))
    assert tuple(arr[10, 10]) == (255, 0, 0)
    assert result.meta["mode"] == "solid"


def test_s5_short_hex_expands() -> None:
    """@s5 #RGB 展开为 #RRGGBB。"""
    img, m = _image_and_mask()
    out = _call(img, m, solid_color="#ABC").image.convert("RGB")
    assert tuple(np.asarray(out)[10, 10]) == (170, 187, 204)


def test_route_accepts_solid_color_without_prompt() -> None:
    """@s6 路由层前置校验必须把 solid_color 算作有效背景来源（真机回归）。"""
    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app) as client:
        token = client.post("/api/auth/login", data={"username": "demo", "password": "demo1234"}).json()["access_token"]
        h = {"Authorization": f"Bearer {token}"}
        up = client.post("/api/images/upload", headers=h, files={"file": ("test.png", _png_bytes(), "image/png")})
        assert up.status_code in (200, 201), up.text
        image_id = up.json()["image_id"]
        r = client.post("/api/tools/background_replace/run", headers=h, json={
            "image_id": image_id, "params": {"solid_color": "#FF0000"},
        })
        assert r.status_code == 200, r.text
        assert r.json().get("result_id")


def _png_bytes() -> bytes:
    import io
    buf = io.BytesIO()
    Image.new("RGB", (80, 80), (200, 180, 160)).save(buf, format="PNG")
    return buf.getvalue()
