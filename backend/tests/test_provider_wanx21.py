"""回归：DashScope provider 必须使用当前万相 2.1 图像编辑接口。"""
from __future__ import annotations

import base64
import io

from PIL import Image

from app.core.config import get_settings
from app.providers.base import FillRequest
from app.providers.dashscope import DashScopeProvider


class _Resp:
    def __init__(self, data: dict | None = None, ok: bool = True, content: bytes = b""):
        self._data = data or {}
        self.ok = ok
        self.status_code = 200 if ok else 400
        self.content = content
        self.text = str(self._data)

    def json(self):
        return self._data

    def raise_for_status(self):
        if not self.ok:
            raise RuntimeError("bad status")


def test_fill_uses_wanx21_imageedit_payload(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "dashscope_api_key", "dummy-key")
    monkeypatch.setattr(get_settings(), "provider_timeout", 5)
    calls: dict[str, object] = {}

    def fake_post(url, headers, json, timeout):
        calls["url"] = url
        calls["headers"] = headers
        calls["json"] = json
        return _Resp({"output": {"task_id": "task-1", "task_status": "PENDING"}})

    def fake_get(url, headers=None, timeout=5):
        if "/tasks/" in url:
            return _Resp({
                "output": {
                    "task_status": "SUCCEEDED",
                    "results": [{"url": "https://example.com/result.png"}],
                }
            })
        buf = io.BytesIO()
        Image.new("RGB", (8, 8), (240, 240, 240)).save(buf, "PNG")
        return _Resp(ok=True, content=buf.getvalue())

    monkeypatch.setattr("app.providers.dashscope.requests.post", fake_post)
    monkeypatch.setattr("app.providers.dashscope.requests.get", fake_get)

    result = DashScopeProvider().fill(FillRequest(
        image=Image.new("RGB", (8, 8), (10, 20, 30)),
        mask=Image.new("L", (8, 8), 255),
        prompt="白色背景",
    ))

    assert calls["url"] == get_settings().dashscope_endpoint
    assert "/image2image/image-synthesis" in str(calls["url"])
    payload = calls["json"]
    assert payload["model"] == "wanx2.1-imageedit"
    assert payload["input"]["function"] == "description_edit_with_mask"
    assert payload["input"]["base_image_url"].startswith("data:image/png;base64,")
    assert payload["input"]["mask_image_url"].startswith("data:image/png;base64,")
    assert calls["headers"]["X-DashScope-Async"] == "enable"
    assert result.provider == "dashscope"


def test_fill_upscales_small_image_to_model_min(monkeypatch) -> None:
    """@b1：真机要求边长 512~4096；小图先等比放大提交，结果还原原尺寸。"""
    monkeypatch.setattr(get_settings(), "dashscope_api_key", "dummy-key")
    monkeypatch.setattr(get_settings(), "provider_timeout", 5)
    captured: dict[str, object] = {}

    def fake_post(url, headers, json, timeout):
        captured["image"] = json["input"]["base_image_url"]
        captured["mask"] = json["input"]["mask_image_url"]
        return _Resp({"output": {"task_id": "task-2", "task_status": "PENDING"}})

    def fake_get(url, headers=None, timeout=5):
        if "/tasks/" in url:
            return _Resp({
                "output": {"task_status": "SUCCEEDED",
                           "results": [{"url": "https://example.com/result.png"}]}
            })
        buf = io.BytesIO()
        Image.new("RGB", (1024, 1024), (255, 255, 255)).save(buf, "PNG")
        return _Resp(ok=True, content=buf.getvalue())

    monkeypatch.setattr("app.providers.dashscope.requests.post", fake_post)
    monkeypatch.setattr("app.providers.dashscope.requests.get", fake_get)

    original = (646, 392)
    result = DashScopeProvider().fill(FillRequest(
        image=Image.new("RGB", original, (10, 20, 30)),
        mask=Image.new("L", original, 255),
        prompt="白色背景",
    ))
    payload_img = Image.open(io.BytesIO(base64.b64decode(
        str(captured["image"]).split(",", 1)[1])))
    payload_mask = Image.open(io.BytesIO(base64.b64decode(
        str(captured["mask"]).split(",", 1)[1])))
    assert min(payload_img.size) >= 512 and max(payload_img.size) <= 4096
    assert payload_mask.size == payload_img.size
    assert result.image.size == original  # 还原原尺寸
