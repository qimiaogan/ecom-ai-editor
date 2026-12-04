"""注册端点与多用户隔离契约（TASKS.md 37）。"""
from __future__ import annotations

import pytest

from app.core import db
from app.core.security import create_access_token


def _register(client, username: str, password: str):
    return client.post("/api/auth/register", json={"username": username, "password": password})


def test_register_creates_user_and_login(client) -> None:
    res = _register(client, "shop-owner", "StrongPass123!")
    assert res.status_code in (200, 201), res.text
    body = res.json()
    assert body["username"] == "shop-owner"
    assert body["access_token"]
    login = client.post("/api/auth/login", data={"username": "shop-owner", "password": "StrongPass123!"})
    assert login.status_code == 200


def test_register_rejects_duplicate_username(client) -> None:
    assert _register(client, "dup-user", "StrongPass123!").status_code in (200, 201)
    assert _register(client, "dup-user", "StrongPass123!").status_code == 409


def test_register_rejects_weak_password(client) -> None:
    assert _register(client, "weak-user", "123").status_code == 422


def test_register_rejects_invalid_username(client) -> None:
    assert _register(client, "bad name!", "StrongPass123!").status_code == 422


def test_registered_users_have_isolated_resources(client, sample_image_bytes) -> None:
    _register(client, "alice", "StrongPass123!")
    _register(client, "bob", "StrongPass123!")
    token_a = client.post("/api/auth/login", data={"username": "alice", "password": "StrongPass123!"}).json()["access_token"]
    token_b = client.post("/api/auth/login", data={"username": "bob", "password": "StrongPass123!"}).json()["access_token"]
    up = client.post("/api/images/upload", headers={"Authorization": f"Bearer {token_a}"},
                     files={"file": ("x.png", sample_image_bytes, "image/png")})
    assert up.status_code == 200
    image_id = up.json()["image_id"]
    # Bob 不能读取 Alice 的私有资源（存在与授权统一 404，防 IDOR）
    denied = client.post("/api/tools/matting/run", headers={"Authorization": f"Bearer {token_b}"},
                         json={"image_id": image_id, "params": {}})
    assert denied.status_code in (404, 403)


def test_registration_can_be_disabled(client, monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "allow_registration", False)
    assert _register(client, "disabled-user", "StrongPass123!").status_code == 403


def test_register_rejects_reserved_username_casefold(client) -> None:
    assert _register(client, "Demo", "StrongPass123!").status_code == 409


def test_register_rejects_bcrypt_overlong_password(client) -> None:
    assert _register(client, "longpass", "A" * 73).status_code == 422


def test_register_rate_limit(client, monkeypatch) -> None:
    from app.core.config import get_settings
    from app.models import RegistrationAttempt

    # DB 为事实源：清表模拟新窗口，不依赖任何进程内缓存
    with db.session_scope() as s:
        s.query(RegistrationAttempt).delete()
    monkeypatch.setattr(get_settings(), "registration_rate_limit", 1)
    assert _register(client, "rate-one", "StrongPass123!").status_code in (200, 201)
    assert _register(client, "rate-two", "StrongPass123!").status_code == 429


def test_user_table_persists(client) -> None:
    """注册后可直接查库确认落库，不是仅内存镜像。"""
    _register(client, "persisted", "StrongPass123!")
    with db.session_scope() as s:
        from app.models import User

        row = s.query(User).filter(User.username == "persisted").first()
        assert row is not None
        assert row.password_hash and row.password_hash != "StrongPass123!"
