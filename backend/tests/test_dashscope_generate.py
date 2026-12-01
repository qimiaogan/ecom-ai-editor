"""回归：文生图真实 provider（DashScope 万相 2.1）提交/轮询/失败显式报错。"""
from __future__ import annotations

import base64
import io

import pytest
from PIL import Image

from app.core.config import get_settings
from app.providers.base import GenerateRequest, ProviderError
from app.providers.dashscope import DashScopeProvider


class _Resp:
    def __init__(self, data: dict | None = None, ok: bool = True, content: bytes = b""):
        self._data = data or {}
        self.ok = ok
        self.status_code = 200 if ok else 400
        self.content = content

    def json(self):
        return self._data

    def raise_for_status(self):
        if not self.ok:
            raise RuntimeError("bad status")


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (255, 255, 255)).save(buf, "PNG")
    return buf.getvalue()


def test_generate_submits_t2i_model_and_restores_size(monkeypatch) -> None:
    """@s1：文生图走 wanx2.1-t2i-turbo，返回图还原请求尺寸。"""
    monkeypatch.setattr(get_settings(), "dashscope_api_key", "dummy-key")
    monkeypatch.setattr(get_settings(), "provider_timeout", 5)
    captured: dict[str, object] = {}

    def fake_post(url, headers, json, timeout):
        captured["url"] = url
        captured["json"] = json
        return _Resp({"output": {"task_id": "t2i-1"}})

    def fake_get(url, headers=None, timeout=5):
        if "/tasks/" in url:
            return _Resp({"output": {"task_status": "SUCCEEDED",
                                     "results": [{"url": "https://example.com/x.png"}]}})
        return _Resp(ok=True, content=_png())

    monkeypatch.setattr("app.providers.dashscope.requests.post", fake_post)
    monkeypatch.setattr("app.providers.dashscope.requests.get", fake_get)
    out = DashScopeProvider().generate(GenerateRequest(
        prompt="白底电商主图", width=768, height=512,
    ))
    assert "/text2image/" in str(captured["url"])
    assert "wanx2.1-t2i" in str(captured["json"]["model"])
    assert captured["json"]["input"]["text"] == "白底电商主图"
    assert "512*768" in str(captured["json"]["parameters"]["size"])
    assert out.image.size == (768, 512)
    assert out.provider == "dashscope"


def test_generate_failure_raises_provider_error(monkeypatch) -> None:
    """@b1：任务失败显式抛错，不返回占位图。"""
    monkeypatch.setattr(get_settings(), "dashscope_api_key", "dummy-key")
    monkeypatch.setattr(get_settings(), "provider_timeout", 5)
    monkeypatch.setattr("app.providers.dashscope.requests.post",
                        lambda *a, **k: _Resp({"output": {"task_id": "t2i-fail"}}))
    monkeypatch.setattr("app.providers.dashscope.requests.get",
                        lambda url, headers=None, timeout=5: _Resp({
                            "output": {"task_status": "FAILED", "message": "content blocked"}
                        }))
    with pytest.raises(ProviderError):
        DashScopeProvider().generate(GenerateRequest(prompt="x"))


def test_generate_without_key_raises(monkeypatch) -> None:
    """@b2：缺 Key 显式失败（不静默 mock）。"""
    monkeypatch.setattr(get_settings(), "dashscope_api_key", "")
    with pytest.raises(ProviderError, match="DASHSCOPE_API_KEY"):
        DashScopeProvider().generate(GenerateRequest(prompt="x"))
