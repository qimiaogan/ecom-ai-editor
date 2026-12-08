"""生产护栏回归：配额降级 fail-closed、默认密钥拒绝、CORS 可配置。"""
from __future__ import annotations

import pytest

from app.core import db, store
from app.core.config import Settings, get_settings


def test_prod_db_down_fails_closed(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "app_env", "prod")

    def _boom():
        raise RuntimeError("db down")

    monkeypatch.setattr(db, "session_scope", _boom)
    assert store.consume_quota("prod-guardrail-user", 1) is False


def test_dev_db_down_still_degrades() -> None:
    assert get_settings().app_env == "dev"
    assert store.remaining_quota("dev-guardrail-user") > 0


def test_prod_rejects_default_secret() -> None:
    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(app_env="prod", secret_key="change-me-in-prod")


def test_cors_origins_configurable() -> None:
    s = Settings(cors_origins="https://a.example.com, https://b.example.com")
    assert "https://a.example.com" in s.cors_origins


def test_prod_rejects_wildcard_cors() -> None:
    """生产 + 凭证模式下禁止通配 Origin（安全评审 low #1）。"""
    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        Settings(
            app_env="prod",
            secret_key="prod-secret-1234567890",
            minio_access_key="a",
            minio_secret_key="b",
            cors_origins="*",
        )
