"""P0-2 导出变换契约测试（docs/specs/subject-transform/contract.md）。"""
from __future__ import annotations

import io

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (200, 200), (255, 255, 255))
    ImageDraw.Draw(img).rectangle([80, 80, 120, 120], fill=(255, 0, 0))
    img.save(buf, format="PNG")
    return buf.getvalue()


def _auth_upload(client: TestClient) -> tuple[dict, str]:
    token = client.post("/api/auth/login", data={"username": "demo", "password": "demo1234"}).json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    up = client.post("/api/images/upload", headers=h, files={"file": ("test.png", _png_bytes(), "image/png")})
    return h, up.json()["image_id"]


def test_s4_export_with_transform_bakes_effect() -> None:
    """@s4 导出带变换参数时，下载图与画布一致（平移+缩放+旋转）。"""
    with TestClient(app) as client:
        h, image_id = _auth_upload(client)
        r = client.post("/api/tools/background_replace/run", headers=h, json={
            "image_id": image_id, "params": {"solid_color": "#FF0000"},
        })
        assert r.status_code == 200, r.text
        result_id = r.json()["result_id"]

        base = client.get(f"/api/export/{result_id}", headers=h).content
        transformed = client.get(
            f"/api/export/{result_id}?x=40&y=20&scale=1.2&rotation=15", headers=h
        ).content
        assert base != transformed
        a = np.asarray(Image.open(io.BytesIO(base)).convert("RGB")).astype(int)
        b = np.asarray(Image.open(io.BytesIO(transformed)).convert("RGB")).astype(int)
        assert np.abs(a - b).sum() > 1000  # 变换确实改变像素分布


def test_s4_transform_rejects_absurd_values() -> None:
    """@b 越界参数 clamp，不报错、不崩。"""
    with TestClient(app) as client:
        h, image_id = _auth_upload(client)
        r = client.post("/api/tools/background_replace/run", headers=h, json={
            "image_id": image_id, "params": {"solid_color": "#FF0000"},
        })
        result_id = r.json()["result_id"]
        out = client.get(
            f"/api/export/{result_id}?x=99999&y=-99999&scale=100&rotation=720", headers=h
        )
        assert out.status_code == 200
