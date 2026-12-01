"""安全回归：换背景同步端点与 SSE 端点都必须计量并记审计。"""
from __future__ import annotations

from app.api import routes_edit
from app.core.security import create_access_token


def _hdr(user: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload(client, sample_image_bytes: bytes, user: str) -> str:
    r = client.post(
        "/api/images/upload",
        files={"file": ("a.png", sample_image_bytes, "image/png")},
        headers=_hdr(user),
    )
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


def test_sync_and_stream_consume_quota_and_log(client, sample_image_bytes: bytes, monkeypatch) -> None:
    calls: list[tuple[str, int]] = []
    logged: list[tuple[str, str, str, str]] = []
    monkeypatch.setattr(routes_edit, "consume_quota", lambda u, n=1: calls.append((u, n)) or True)
    monkeypatch.setattr(
        routes_edit,
        "log_edit",
        lambda u, tool, iid, rid, meta=None: logged.append((u, tool, iid, rid)),
    )
    iid = _upload(client, sample_image_bytes, "quota-user")
    headers = _hdr("quota-user")

    r = client.post(
        "/api/edit/background-replace",
        json={"image_id": iid, "prompt": "白色背景"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    s = client.get(
        "/api/edit/background-replace/stream",
        params={"image_id": iid, "prompt": "白色背景"},
        headers=headers,
    )
    assert s.status_code == 200, s.text

    assert calls == [("quota-user", 1), ("quota-user", 1)]
    assert len(logged) == 2


def test_stream_does_not_charge_for_unauthorized_image(
    client, sample_image_bytes: bytes, monkeypatch
) -> None:
    """越权/不存在图片在扣费前 404，不能先扣配额再在线程内失败。"""
    calls: list[tuple[str, int]] = []
    monkeypatch.setattr(routes_edit, "consume_quota", lambda u, n=1: calls.append((u, n)) or True)
    iid = _upload(client, sample_image_bytes, "quota-owner")
    r = client.get(
        "/api/edit/background-replace/stream",
        params={"image_id": iid, "prompt": "白底"},
        headers=_hdr("quota-attacker"),
    )
    assert r.status_code == 404
    assert calls == []


def test_over_quota_returns_429_before_stream_starts(client, sample_image_bytes: bytes, monkeypatch) -> None:
    monkeypatch.setattr(routes_edit, "consume_quota", lambda u, n=1: False)
    iid = _upload(client, sample_image_bytes, "quota-user-2")
    headers = _hdr("quota-user-2")

    r = client.post(
        "/api/edit/background-replace",
        json={"image_id": iid, "prompt": "白色背景"},
        headers=headers,
    )
    assert r.status_code == 429, r.text
    s = client.get(
        "/api/edit/background-replace/stream",
        params={"image_id": iid, "prompt": "白色背景"},
        headers=headers,
    )
    assert s.status_code == 429, s.text
