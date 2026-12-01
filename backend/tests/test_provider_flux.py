"""provider-flux 契约测试（@s1-@s8 / @b1-@b7）。

原则：离线 CI 默认 FORCE_MOCK=true；真实模型调用通过 mock requests 验证「接线正确」，
不依赖外网。缺 Key / 5xx / 超时 / 未知名 均须显式报错（不静默降级）。
"""
import io
from unittest.mock import MagicMock, patch

import pytest
from PIL import Image

from app.core.config import get_settings
from app.providers.base import FillRequest, ProviderError
from app.providers.mock import MockProvider
from app.providers.router import resolve_provider


# ───────────── fixtures ─────────────
@pytest.fixture
def real_settings(monkeypatch):
    monkeypatch.setenv("FORCE_MOCK", "false")
    monkeypatch.setenv("PREMIUM_PROVIDER", "flux_fill")
    monkeypatch.setenv("STANDARD_PROVIDER", "dashscope")
    monkeypatch.setenv("FLUX_API_KEY", "k-flux")
    monkeypatch.setenv("DASHSCOPE_API_KEY", "k-ds")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def real_no_key(monkeypatch):
    monkeypatch.setenv("FORCE_MOCK", "false")
    monkeypatch.setenv("PREMIUM_PROVIDER", "flux_fill")
    monkeypatch.setenv("STANDARD_PROVIDER", "dashscope")
    # 显式空值覆盖 .env 中开发者真实填入的 Key，确保“缺 Key”场景可复现。
    monkeypatch.setenv("FLUX_API_KEY", "")
    monkeypatch.setenv("DASHSCOPE_API_KEY", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _case():
    img = Image.new("RGB", (64, 64), (120, 80, 40))
    mask = Image.new("L", (64, 64), 0)
    mask.paste(Image.new("L", (24, 24), 255), (4, 4))
    return img, mask


def _png_bytes(color=(200, 100, 50)):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color).save(buf, "PNG")
    return buf.getvalue()


# ───────────── @s2 ─────────────
def test_s2_force_mock_uses_mock_provider():
    p = resolve_provider("background_replace")
    assert p.name == "mock"
    assert isinstance(p, MockProvider)


# ───────────── @s1 ─────────────
def test_s1_routing_resolves_flux_fill(real_settings):
    assert resolve_provider("background_replace").name == "flux_fill"


def test_s1_flux_real_call_returns_image(real_settings):
    import app.providers.flux_fill as ff

    post = MagicMock(); post.status_code = 200
    post.json.return_value = {"sample": "http://x/r.png"}
    get = MagicMock(); get.status_code = 200; get.content = _png_bytes()
    with patch("requests.post", return_value=post), patch("requests.get", return_value=get):
        res = ff.FluxFillProvider().fill(FillRequest(*_case(), prompt="白底"))
    assert res.provider == "flux_fill"
    assert res.image.size == (64, 64)


# ───────────── @s3 ─────────────
def test_s3_routing_by_cost_tier(real_settings):
    assert resolve_provider("background_replace").name == "flux_fill"  # premium
    assert resolve_provider("recolor").name == "dashscope"             # standard


# ───────────── @s4 / @b1 ─────────────
def test_s4_missing_flux_key_raises(real_no_key):
    import app.providers.flux_fill as ff

    with pytest.raises(ProviderError) as ei:
        ff.FluxFillProvider().fill(FillRequest(*_case(), prompt="x"))
    assert "FLUX_API_KEY 未配置" in str(ei.value)


# ───────────── @s5 / @b3 ─────────────
def test_s4_placeholder_flux_key_raises(monkeypatch):
    """@b2：.env 里 FLUX_API_KEY=false 之类占位值必须按缺 Key 处理，不发裸请求。"""
    import app.providers.flux_fill as ff

    monkeypatch.setattr(get_settings(), "flux_api_key", "false")
    with pytest.raises(ProviderError, match="FLUX_API_KEY 未配置"):
        ff.FluxFillProvider().fill(FillRequest(*_case(), prompt="x"))


def test_s5_flux_5xx_raises(real_settings):
    import app.providers.flux_fill as ff

    post = MagicMock(); post.status_code = 503
    with patch("requests.post", return_value=post):
        with pytest.raises(ProviderError):
            ff.FluxFillProvider().fill(FillRequest(*_case(), prompt="x"))


def test_s5_flux_timeout_raises(real_settings):
    import app.providers.flux_fill as ff
    import requests as req_mod

    with patch("requests.post", side_effect=req_mod.Timeout("t")):
        with pytest.raises(ProviderError):
            ff.FluxFillProvider().fill(FillRequest(*_case(), prompt="x"))


# ───────────── @s6 / @b5 ─────────────
def test_s6_unknown_provider_raises_valueerror(real_settings):
    with pytest.raises(ValueError):
        resolve_provider("background_replace", "bogus")


def test_s6_route_unknown_provider_returns_400(client, auth_headers):
    img = Image.new("RGB", (64, 64), (120, 80, 40))
    buf = io.BytesIO(); img.save(buf, "PNG")
    iid = client.post(
        "/api/images/upload",
        files={"file": ("a.png", buf.getvalue(), "image/png")},
        headers=auth_headers,
    ).json()["image_id"]
    r = client.post(
        "/api/edit/background-replace",
        json={"image_id": iid, "prompt": "白底", "provider": "bogus"},
        headers=auth_headers,
    )
    assert r.status_code == 400


# ───────────── @s7 ─────────────
def test_s7_dashscope_real_call_returns_image(real_settings):
    import app.providers.dashscope as ds

    post = MagicMock(); post.status_code = 200
    post.json.return_value = {"output": {"task_id": "t1"}}
    poll = MagicMock()
    poll.status_code = 200
    poll.json.return_value = {"output": {"task_status": "SUCCEEDED",
                                         "results": [{"url": "http://x/r.png"}]}}
    img_get = MagicMock(); img_get.status_code = 200; img_get.content = _png_bytes()
    with patch("requests.post", return_value=post), \
         patch("requests.get", side_effect=[poll, img_get]):
        res = ds.DashScopeProvider().fill(FillRequest(*_case(), prompt="白底"))
    assert res.provider == "dashscope"
    assert res.image.size == (64, 64)


# ───────────── @b4 ─────────────
def test_b4_force_mock_explicit_real_provider_rejected():
    # 默认 conftest 环境 FORCE_MOCK=true：即便显式请求真实 provider 也须显式拒绝，不静默降级
    with pytest.raises(ProviderError):
        resolve_provider("background_replace", "flux_fill")


# ───────────── @s8 / 产品像素保留 ─────────────
def test_s8_validate_product_preserved():
    img, mask = _case()
    out = MockProvider().fill(FillRequest(image=img, mask=mask, prompt="x")).image
    assert MockProvider().validate_product_preserved(img, out, mask)  # mask=0 区产品像素保留
