"""订阅计费闭环：服务端签发/变更、审计、旧 token 作废、高水位防切档清零。"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core import store
from app.core.config import get_settings
from app.core.security import create_access_token


def _hdr(user: str, pv: int = 0) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user, pv=pv)}"}


def test_s1_admin_changes_plan_and_invalidates_old_token(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    r = client.post("/api/billing/plan",
                    json={"user": "alice", "plan": "pro"}, headers=_hdr("admin"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["plan"] == "pro" and body["version"] == 1
    # 变更前的 token 作废
    assert client.get("/api/usage", headers=_hdr("alice", 0)).status_code == 401
    # 新 token 生效
    assert client.get("/api/usage", headers=_hdr("alice", 1)).json()["plan"] == "pro"


def test_b1_non_admin_cannot_change_plan(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    r = client.post("/api/billing/plan",
                    json={"user": "alice", "plan": "max"}, headers=_hdr("mallory"))
    assert r.status_code == 403


def test_b2_unknown_plan_rejected(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    r = client.post("/api/billing/plan",
                    json={"user": "alice", "plan": "vip"}, headers=_hdr("admin"))
    assert r.status_code == 400


def test_s2_audit_log_records_change(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    client.post("/api/billing/plan", json={"user": "bob", "plan": "pro"}, headers=_hdr("admin"))
    r = client.get("/api/billing/audit", headers=_hdr("admin"))
    assert r.status_code == 200
    items = r.json()["items"]
    assert any(i["target_user"] == "bob" and i["to_plan"] == "pro" for i in items)


def test_s3_downgrade_upgrade_keeps_high_water(client: TestClient, monkeypatch) -> None:
    """真实消耗后再切档：升级重置、降级不清零、切回高档不重复重置。"""
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    monkeypatch.setattr(get_settings(), "quota_daily", 2)
    monkeypatch.setattr(get_settings(), "quota_tiers", "pro:5")
    store._QUOTA.pop("carol", None)
    r = client.post("/api/billing/plan", json={"user": "carol", "plan": "pro"},
                    headers=_hdr("admin"))
    assert r.status_code == 200, r.text
    assert store.consume_quota("carol", 5, limit=5) is True
    assert store.consume_quota("carol", 1, limit=5) is False
    # 降级：用量保留，剩余 clamp 到 0
    r = client.post("/api/billing/plan", json={"user": "carol", "plan": "free"},
                    headers=_hdr("admin"))
    assert r.status_code == 200, r.text
    used = client.get("/api/usage", headers=_hdr("carol", 2)).json()
    assert used["plan"] == "free" and used["limit"] == 2 and used["remaining"] == 0
    # 再升级：高水位生效，不得重新拿到 5 次额度
    r = client.post("/api/billing/plan", json={"user": "carol", "plan": "pro"},
                    headers=_hdr("admin"))
    assert r.status_code == 200, r.text
    used = client.get("/api/usage", headers=_hdr("carol", 3)).json()
    assert used["plan"] == "pro" and used["limit"] == 5 and used["remaining"] == 0


def test_s4_stale_token_can_read_status(client: TestClient, monkeypatch) -> None:
    """旧 token 仍可读本人套餐状态（前端提示），但不能访问业务接口。"""
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    client.post("/api/billing/plan", json={"user": "dave", "plan": "max"}, headers=_hdr("admin"))
    r = client.get("/api/billing/status", headers=_hdr("dave", 0))
    assert r.status_code == 200 and r.json()["plan"] == "max"
    assert client.get("/api/usage", headers=_hdr("dave", 0)).status_code == 401


def test_b4_admin_cannot_change_own_plan(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_users", "admin")
    r = client.post("/api/billing/plan", json={"user": "admin", "plan": "max"},
                    headers=_hdr("admin"))
    assert r.status_code == 403


def test_b5_demo_cannot_be_admin_without_own_hash(monkeypatch) -> None:
    """管理员口令与 demo 隔离：demo 账号不得凭公开口令获得管理员身份。"""
    from app.core.config import Settings
    from app.core.security import authenticate

    s = get_settings()
    monkeypatch.setattr(s, "admin_users", "admin")
    monkeypatch.setattr(s, "admin_password_hash", "")
    assert authenticate("admin", "demo1234") is None
    with pytest.raises(ValueError, match="demo"):
        Settings(app_env="prod", secret_key="prod-secret-1234567890",
                 admin_users="demo", admin_password_hash="$2b$12$fakehash")


def test_b6_malformed_pv_returns_401(client: TestClient) -> None:
    from jose import jwt

    settings = get_settings()
    token = jwt.encode({"sub": "mallory", "exp": 9_999_999_999, "pv": "not-int"},
                       settings.secret_key, algorithm="HS256")
    r = client.get("/api/usage", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


def test_b3_admin_list_empty_by_default(client: TestClient) -> None:
    """默认无管理员，变更端点 fail-closed（403）。"""
    r = client.post("/api/billing/plan",
                    json={"user": "alice", "plan": "pro"}, headers=_hdr("nobody"))
    assert r.status_code == 403
