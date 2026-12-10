"""素材中心契约测试（docs/specs/library-and-tools/contract.md）。"""
from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token


def _hdr(user: str) -> dict[str, str]:
    from app.core.security import create_access_token
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _asset(name: str = "主图", source: str = "upload", ref: str = "img-1") -> dict:
    return {"name": name, "category": "商品主图", "source": source, "ref_asset_id": ref}


def _create_asset(client: TestClient, user: str = "alice", name: str = "主图",
                  source: str = "upload", ref: str = "img-1") -> str:
    r = client.post("/api/library/assets", json=_asset(name, source, ref), headers=_hdr(user))
    assert r.status_code == 200, r.text
    return r.json()["id"]


# ---- @s3 我的空间 ----
def test_s3_assets_owner_isolated(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    assert any(i["id"] == aid for i in client.get("/api/library/assets", headers=_hdr("alice")).json()["items"])
    assert all(i["id"] != aid for i in client.get("/api/library/assets", headers=_hdr("bob")).json()["items"])


def test_s3_delete_other_user_asset_404(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    r = client.delete(f"/api/library/assets/{aid}", headers=_hdr("bob"))
    assert r.status_code == 404


def test_s3_source_whitelist(client: TestClient) -> None:
    r = client.post("/api/library/assets", json={**_asset(), "source": "hack"}, headers=_hdr("alice"))
    assert r.status_code in (400, 422)


# ---- @s4 收藏 ----
def test_s4_favorite_asset_and_no_copy(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    before = len(client.get("/api/library/assets", headers=_hdr("alice")).json()["items"])
    r = client.post("/api/library/favorites", json={"target_type": "asset", "target_id": aid}, headers=_hdr("alice"))
    assert r.status_code == 200, r.text
    favs = client.get("/api/library/favorites", headers=_hdr("alice")).json()["items"]
    assert any(f["target_id"] == aid for f in favs)
    # 收藏不复制素材：收藏前后我的空间资产总数不变，且目标资产只有 1 条
    after = client.get("/api/library/assets", headers=_hdr("alice")).json()["items"]
    assert len(after) == before
    assert len([i for i in after if i["id"] == aid]) == 1


def test_s4_favorite_foreign_asset_rejected(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    r = client.post("/api/library/favorites", json={"target_type": "asset", "target_id": aid}, headers=_hdr("bob"))
    assert r.status_code == 404


def test_s4_unfavorite(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    client.post("/api/library/favorites", json={"target_type": "asset", "target_id": aid}, headers=_hdr("alice"))
    r = client.delete(f"/api/library/favorites/asset/{aid}", headers=_hdr("alice"))
    assert r.status_code == 200
    assert all(f["target_id"] != aid for f in client.get("/api/library/favorites", headers=_hdr("alice")).json()["items"])


# ---- @s4b 模板收藏（任务 142） ----
def test_s4b_favorite_template(client: TestClient) -> None:
    r = client.post("/api/library/favorites", json={"target_type": "template", "target_id": "ling-12345"}, headers=_hdr("alice"))
    assert r.status_code == 200, r.text
    favs = client.get("/api/library/favorites", headers=_hdr("alice")).json()["items"]
    item = next((f for f in favs if f["target_type"] == "template" and f["target_id"] == "ling-12345"), None)
    assert item is not None
    assert item.get("title") == "系统模板"  # 未知模板 id 兜底标题


def test_s4b_template_favorite_rejects_long_id(client: TestClient) -> None:
    r = client.post("/api/library/favorites",
                    json={"target_type": "template", "target_id": "x" * 80},
                    headers=_hdr("alice"))
    assert r.status_code == 422


# ---- @s5 软删 + 恢复原位 ----
def test_s5_soft_delete_and_restore(client: TestClient) -> None:
    aid = _create_asset(client, "alice", "恢复测试")
    client.post("/api/library/favorites", json={"target_type": "asset", "target_id": aid}, headers=_hdr("alice"))
    r = client.delete(f"/api/library/assets/{aid}", headers=_hdr("alice"))
    assert r.status_code == 200
    rid = r.json()["id"]
    assert all(i["id"] != aid for i in client.get("/api/library/assets", headers=_hdr("alice")).json()["items"])
    assert any(i["id"] == rid for i in client.get("/api/library/recycle", headers=_hdr("alice")).json()["items"])

    r2 = client.post(f"/api/library/recycle/{rid}/restore", headers=_hdr("alice"))
    assert r2.status_code == 200, r2.text
    assert any(i["id"] == aid for i in client.get("/api/library/assets", headers=_hdr("alice")).json()["items"])
    assert any(f["target_id"] == aid for f in client.get("/api/library/favorites", headers=_hdr("alice")).json()["items"])
    assert all(i["id"] != rid for i in client.get("/api/library/recycle", headers=_hdr("alice")).json()["items"])


def test_s5_restore_foreign_recycle_404(client: TestClient) -> None:
    aid = _create_asset(client, "alice")
    rid = client.delete(f"/api/library/assets/{aid}", headers=_hdr("alice")).json()["id"]
    assert client.post(f"/api/library/recycle/{rid}/restore", headers=_hdr("bob")).status_code == 404


# ---- @s6 永久删除真删 MinIO ----
def _fake_minio(monkeypatch, store, deleted: list[str]) -> None:
    class _FakeMinio:
        def remove_object(self, bucket, name):
            deleted.append(name)
    monkeypatch.setattr(store, "_minio", lambda: _FakeMinio())


def test_s6_permanent_delete_removes_minio(client: TestClient, monkeypatch) -> None:
    from app.core import store

    ref = "img-s6-" + uuid.uuid4().hex[:8]
    store.put_bytes(ref, b"png", owner="alice")
    deleted: list[str] = []
    _fake_minio(monkeypatch, store, deleted)

    aid = _create_asset(client, "alice", ref=ref)
    rid = client.delete(f"/api/library/assets/{aid}", headers=_hdr("alice")).json()["id"]
    r = client.delete(f"/api/library/recycle/{rid}", headers=_hdr("alice"))
    assert r.status_code == 200, r.text
    assert ref in deleted
    assert store.owner_of(ref) is None
    assert all(i["id"] != rid for i in client.get("/api/library/recycle", headers=_hdr("alice")).json()["items"])


def test_s6_result_purge_deletes_res_object(client: TestClient, monkeypatch) -> None:
    """B2：result 内部 key 是 res:<id>，对象名 res/<id>，不能删裸 id。"""
    from app.core import store

    ref = "res-s6-" + uuid.uuid4().hex[:8]
    store.put_bytes(f"res:{ref}", b"png", owner="alice")
    deleted: list[str] = []
    _fake_minio(monkeypatch, store, deleted)

    aid = _create_asset(client, "alice", source="result", ref=ref)
    rid = client.delete(f"/api/library/assets/{aid}", headers=_hdr("alice")).json()["id"]
    r = client.delete(f"/api/library/recycle/{rid}", headers=_hdr("alice"))
    assert r.status_code == 200, r.text
    assert f"res/{ref}" in deleted
    assert ref not in deleted


def test_s6_foreign_object_cannot_be_registered_or_deleted(client: TestClient, monkeypatch) -> None:
    """B1：他人对象名不可被登记进自己的我的空间，更不能被借服务端权限删除。"""
    from app.core import store

    ref = "img-bob-" + uuid.uuid4().hex[:8]
    store.put_bytes(ref, b"png", owner="bob")
    deleted: list[str] = []
    _fake_minio(monkeypatch, store, deleted)

    r = client.post("/api/library/assets", json=_asset(ref=ref), headers=_hdr("alice"))
    assert r.status_code == 403
    assert deleted == []
    assert store.owner_of(ref) == "bob"


def test_s6_template_purge_keeps_public_asset(client: TestClient, monkeypatch) -> None:
    """模板引用的是公开 CMS 素材，永久删除只删本地记录，不得删公共对象。"""
    from app.core import store

    deleted: list[str] = []
    _fake_minio(monkeypatch, store, deleted)

    aid = _create_asset(client, "alice", source="template", ref="cms-" + "a" * 32)
    rid = client.delete(f"/api/library/assets/{aid}", headers=_hdr("alice")).json()["id"]
    assert client.delete(f"/api/library/recycle/{rid}", headers=_hdr("alice")).status_code == 200
    assert deleted == []
