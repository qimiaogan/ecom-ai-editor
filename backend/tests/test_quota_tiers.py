"""订阅计费多档 quota：套餐从服务端签发的 JWT claim 读取，未知档回落免费。"""
from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import Settings, get_settings, plan_limit
from app.core.security import create_access_token, decode_token_payload
from app.core.store import _QUOTA, consume_quota, remaining_quota


def _hdr(user: str, plan: str | None = None) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user, plan)}"}


def _upload(client: TestClient, user: str, plan: str | None = None) -> str:
    buf = io.BytesIO()
    Image.new("RGB", (60, 40), (10, 20, 30)).save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/images/upload", files={"file": ("a.png", buf, "image/png")},
                    headers=_hdr(user, plan))
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


def test_s1_tier_limits_are_parsed() -> None:
    """@s1：free 档沿用 quota_daily，其它档由 QUOTA_TIERS 配置解析。"""
    s = Settings(quota_daily=50, quota_tiers="pro:300,max:1000")
    assert s.quota_limits == {"free": 50, "pro": 300, "max": 1000}


def test_b1_invalid_tier_config_rejected() -> None:
    """@b1：非法档位配置启动即失败，不静默用错额度。"""
    with pytest.raises(ValueError, match="quota_tiers"):
        Settings(quota_tiers="pro:abc")


def test_s2_token_carries_server_issued_plan() -> None:
    """@s2：JWT 带服务端签发的 plan；无 claim 时按默认免费档。"""
    pro = decode_token_payload(create_access_token("tier_s2", "pro"))
    plain = decode_token_payload(create_access_token("tier_s2"))
    assert pro is not None and pro["plan"] == "pro"
    assert plain is not None and plain["plan"] == get_settings().default_plan


def test_s3_usage_endpoint_reflects_tier(client: TestClient, monkeypatch) -> None:
    """@s3：GET /api/usage 返回当前档位额度与剩余量。"""
    monkeypatch.setattr(get_settings(), "quota_tiers", "pro:300,max:1000")
    u = "tier_s3"
    _QUOTA.pop(u, None)
    r = client.get("/api/usage", headers=_hdr(u, "pro"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["plan"] == "pro" and body["limit"] == 300
    assert body["remaining"] == 300 and body["used"] == 0


def test_b2_unknown_plan_falls_back_to_free(client: TestClient, monkeypatch) -> None:
    """@b2：伪造/过期档位一律回落免费，绝不放大额度。"""
    monkeypatch.setattr(get_settings(), "quota_tiers", "pro:300")
    r = client.get("/api/usage", headers=_hdr("tier_b2", "vip999"))
    assert r.status_code == 200
    assert r.json()["plan"] == "free"
    assert r.json()["limit"] == get_settings().quota_daily


def test_s4_tier_upgrade_resets_daily_count(monkeypatch) -> None:
    """@s4：额度上限变化视为新周期，升级后立即按新档计算。"""
    s = get_settings()
    monkeypatch.setattr(s, "quota_daily", 2)
    monkeypatch.setattr(s, "quota_tiers", "pro:5")
    u = "tier_s4"
    _QUOTA.pop(u, None)
    assert consume_quota(u, 2, limit=plan_limit("free")) is True
    assert consume_quota(u, 1, limit=plan_limit("free")) is False
    assert consume_quota(u, 3, limit=plan_limit("pro")) is True
    assert remaining_quota(u, plan_limit("pro")) == 2


def test_b3_downgrade_keeps_count_and_no_reset_oscillation(monkeypatch) -> None:
    """@b3：只允许升级重置；降级保留用量，来回切档不得反复清零。"""
    s = get_settings()
    monkeypatch.setattr(s, "quota_daily", 2)
    monkeypatch.setattr(s, "quota_tiers", "pro:5")
    u = "tier_b3"
    _QUOTA.pop(u, None)
    assert consume_quota(u, 2, limit=plan_limit("free")) is True
    assert consume_quota(u, 1, limit=plan_limit("free")) is False
    assert remaining_quota(u, plan_limit("pro")) == 5       # 升级重置为 pro 满额
    assert consume_quota(u, 3, limit=plan_limit("pro")) is True
    assert remaining_quota(u, plan_limit("free")) == 0      # 降级不清零
    assert consume_quota(u, 1, limit=plan_limit("free")) is False
    assert remaining_quota(u, plan_limit("pro")) == 2       # 切回高档仍保留用量


def test_b4_usage_endpoint_is_read_only(client: TestClient, monkeypatch) -> None:
    """@b4：GET /api/usage 用低档 token 查询不得重置高档计数。"""
    monkeypatch.setattr(get_settings(), "quota_tiers", "pro:5")
    u = "tier_b4"
    _QUOTA.pop(u, None)
    assert consume_quota(u, 2, limit=plan_limit("pro")) is True
    before = remaining_quota(u, plan_limit("pro"))
    r = client.get("/api/usage", headers=_hdr(u, "free"))
    assert r.status_code == 200
    assert remaining_quota(u, plan_limit("pro")) == before


def test_s6_server_assignment_overrides_token_claim(client: TestClient, monkeypatch) -> None:
    """@s6：服务端配置的订阅关系覆盖 token 自述 claim；未分配用户回落免费。"""
    monkeypatch.setattr(get_settings(), "user_plans", "tier_s6:pro")
    mine = client.get("/api/usage", headers=_hdr("tier_s6", "free"))
    other = client.get("/api/usage", headers=_hdr("tier_other", "vip"))
    assert mine.json()["plan"] == "pro"
    assert other.json()["plan"] == "free"


def test_s7_edit_route_honors_plan(client: TestClient, monkeypatch) -> None:
    """@s7：换背景同步端点同样按套餐上限计量。"""
    s = get_settings()
    monkeypatch.setattr(s, "quota_daily", 1)
    monkeypatch.setattr(s, "quota_tiers", "pro:3")
    monkeypatch.setattr(s, "user_plans", "tier_s7:pro")
    u = "tier_s7"
    _QUOTA.pop(u, None)
    iid = _upload(client, u, "pro")
    for _ in range(3):
        r = client.post("/api/edit/background-replace",
                        json={"image_id": iid, "prompt": "白底"}, headers=_hdr(u, "pro"))
        assert r.status_code == 200, r.text
    r = client.post("/api/edit/background-replace",
                    json={"image_id": iid, "prompt": "白底"}, headers=_hdr(u, "pro"))
    assert r.status_code == 429


def test_s5_pro_user_exceeds_free_limit(client: TestClient, monkeypatch) -> None:
    """@s5：pro 用户可超过免费档上限，用尽后仍返回 429。"""
    s = get_settings()
    monkeypatch.setattr(s, "quota_daily", 1)
    monkeypatch.setattr(s, "quota_tiers", "pro:3")
    u = "tier_s5"
    _QUOTA.pop(u, None)
    iid = _upload(client, u, "pro")
    for _ in range(3):
        r = client.post("/api/tools/adjust/run",
                        json={"image_id": iid, "params": {"brightness": 1.1}},
                        headers=_hdr(u, "pro"))
        assert r.status_code == 200, r.text
    r = client.post("/api/tools/adjust/run",
                    json={"image_id": iid, "params": {"brightness": 1.1}},
                    headers=_hdr(u, "pro"))
    assert r.status_code == 429
