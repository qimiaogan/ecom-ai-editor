"""security-reviewer follow-up：上传边界 / owner 严格模式 / 生产护栏 / 错误回显。"""
from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core import store
from app.core.config import Settings, get_settings
from app.core.security import create_access_token


def _hdr(user: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _png(size=(32, 32)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, (10, 20, 30)).save(buf, "PNG")
    return buf.getvalue()


def test_upload_rejects_bad_mime(client: TestClient) -> None:
    r = client.post("/api/images/upload",
                    files={"file": ("a.txt", _png(), "text/plain")}, headers=_hdr("up"))
    assert r.status_code == 400


def test_upload_rejects_oversized(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "max_upload_bytes", 10)
    r = client.post("/api/images/upload",
                    files={"file": ("a.png", _png(), "image/png")}, headers=_hdr("up"))
    assert r.status_code == 413


def test_upload_rejects_corrupt_payload(client: TestClient) -> None:
    r = client.post("/api/images/upload",
                    files={"file": ("a.png", b"not-an-image", "image/png")}, headers=_hdr("up"))
    assert r.status_code == 400


def test_upload_rejects_huge_pixel_bomb(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "max_upload_pixels", 16)
    r = client.post("/api/images/upload",
                    files={"file": ("a.png", _png((32, 32)), "image/png")}, headers=_hdr("up"))
    assert r.status_code == 413


def test_owner_strict_denies_unowned(client: TestClient, monkeypatch) -> None:
    """严格模式下无 owner 记录的资源一律 404，不再宽松放行。"""
    monkeypatch.setattr(get_settings(), "owner_strict", True)
    monkeypatch.setattr(store, "owner_of", lambda key: None)
    r = client.get("/api/results/not-owned", headers=_hdr("attacker"))
    assert r.status_code == 404


def test_prod_guard_rejects_default_minio_credentials() -> None:
    with pytest.raises(ValueError, match="MINIO"):
        Settings(app_env="prod", secret_key="random-secret-1234567890")


def test_dev_db_failure_with_external_db_is_fail_closed(monkeypatch) -> None:
    """即便 app_env=dev，只要配置了外部 DB，配额故障也必须拒绝。"""
    from app.core import db

    def _boom():
        raise RuntimeError("db down")

    monkeypatch.setattr(get_settings(), "database_url", "postgresql://u:p@db:5432/ecom")
    monkeypatch.setattr(get_settings(), "app_env", "dev")
    monkeypatch.setattr(db, "session_scope", _boom)
    assert store.consume_quota("quota-strict-user", 1) is False


def test_edit_error_echo_is_whitelisted(monkeypatch) -> None:
    """内部 ValueError 文案不得回显；仅白名单错误（未知 provider）可回显。"""
    from app.api import routes_edit

    class _Spec:
        def handler(self, img, params):
            raise ValueError("secret internal path /tmp/key")

    monkeypatch.setattr(routes_edit, "get_tool", lambda name: _Spec())
    monkeypatch.setattr(routes_edit, "_load", lambda iid, user: object())
    monkeypatch.setattr(routes_edit, "_consume", lambda user, plan: True)
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as ei:
        routes_edit.background_replace(
            inp=type("B", (), {
                "image_id": "x", "prompt": "白底", "provider": None, "seed": None,
                "lighting": 1.0, "grain": 0.6, "brush_strokes": [],
            })(),
            user="u", plan="free",
        )
    assert ei.value.status_code == 502
    assert "secret" not in str(ei.value.detail)


def test_backfill_owner_persists(monkeypatch) -> None:
    monkeypatch.setattr(store, "_OWNERS", {})
    store.backfill_owner("img:legacy", "alice")
    assert store.owner_of("img:legacy") == "alice"
