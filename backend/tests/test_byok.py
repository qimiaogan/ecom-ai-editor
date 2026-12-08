"""BYOK 请求级 Key：不落库、不进 SSE、不进日志，Provider 实例临时持有。"""
from __future__ import annotations

import io

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from app.api.deps import ProviderContext, current_provider_context, provider_context
from app.core.config import get_settings
from app.providers.base import ProviderError, redact_key
from app.providers.dashscope import DashScopeProvider
from app.providers.router import resolve_provider


def _headers(token: str, key: str = "sk-byok-secret-123") -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "X-Provider-Name": "dashscope",
        "X-Provider-Key": key,
    }


def _upload(client: TestClient, token: str) -> str:
    buf = io.BytesIO()
    Image.new("RGB", (200, 160), (120, 80, 40)).save(buf, "PNG")
    r = client.post(
        "/api/images/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("img.png", buf.getvalue(), "image/png")},
    )
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


def test_provider_context_is_request_scoped() -> None:
    assert current_provider_context().is_empty()
    ctx = ProviderContext(provider="dashscope", api_key="sk-byok-secret-123")
    with provider_context(ctx):
        assert current_provider_context().api_key == "sk-byok-secret-123"
    assert current_provider_context().is_empty()


def test_resolve_provider_uses_header_provider_and_key(monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "force_mock", False)
    ctx = ProviderContext(provider="dashscope", api_key="sk-byok-secret-123")
    with provider_context(ctx):
        provider = resolve_provider("background_replace", explicit="mock")
    assert provider.name == "dashscope"
    assert provider.api_key == "sk-byok-secret-123"


def test_redact_key_removes_secret_from_error_text() -> None:
    text = "DashScope 调用失败 sk-byok-secret-123"
    assert "sk-byok-secret-123" not in redact_key(text, "sk-byok-secret-123")
    assert "***" in redact_key(text, "sk-byok-secret-123")


def test_run_tool_never_echoes_or_persists_key(client: TestClient, auth_headers, monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "force_mock", False)
    seen: list[str] = []

    def fake_fill(self, req):
        seen.append(self.api_key or "")
        return type("R", (), {
            "image": Image.new("RGB", req.image.size, (255, 255, 255)),
            "provider": self.name,
            "seed": req.seed,
        })()

    monkeypatch.setattr(DashScopeProvider, "fill", fake_fill)
    image_id = _upload(client, auth_headers["Authorization"].split()[1])
    token = auth_headers["Authorization"].split()[1]

    r = client.post(
        "/api/tools/background_replace/run",
        headers=_headers(token),
        json={"image_id": image_id, "params": {"prompt": "白色背景"}},
    )
    assert r.status_code == 200, r.text
    assert seen == ["sk-byok-secret-123"]
    assert "sk-byok-secret-123" not in r.text
    history = client.get("/api/history", headers=auth_headers)
    assert history.status_code == 200
    assert "sk-byok-secret-123" not in history.text


def test_sse_never_emits_key(client: TestClient, auth_headers, monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "force_mock", False)
    seen: list[str] = []

    def fake_fill(self, req):
        seen.append(self.api_key or "")
        return type("R", (), {
            "image": Image.new("RGB", req.image.size, (255, 255, 255)),
            "provider": self.name,
            "seed": req.seed,
        })()

    monkeypatch.setattr(DashScopeProvider, "fill", fake_fill)
    image_id = _upload(client, auth_headers["Authorization"].split()[1])
    token = auth_headers["Authorization"].split()[1]

    r = client.get(
        "/api/edit/background-replace/stream",
        headers=_headers(token),
        params={"image_id": image_id, "prompt": "白色背景"},
    )
    assert r.status_code == 200, r.text
    assert seen == ["sk-byok-secret-123"]
    assert "sk-byok-secret-123" not in r.text
