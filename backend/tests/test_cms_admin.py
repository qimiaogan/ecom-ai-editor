"""素材后台契约测试（docs/specs/cms-admin/contract.md @s1..@s7）。"""
from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token


def _hdr(user: str = "demo") -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


@pytest.fixture(autouse=True)
def _admin(monkeypatch):
    monkeypatch.setattr("app.core.config.Settings.admin_users", "cmsadmin", raising=False)
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "admin_users", "cmsadmin")
    yield


def _campaign(**overrides) -> dict:
    base = {
        "title": "年货节", "subtitle": "年味礼盒", "cover_asset_id": "asset-1",
        "category": "活动运营", "start_at": time.time() - 60,
        "end_at": time.time() + 3600, "sort_order": 1,
    }
    base.update(overrides)
    return base


def _material(**overrides) -> dict:
    base = {
        "title": "礼盒主图", "category": "商品主图", "prompt": "年味礼盒商品图",
        "ratio": "1:1", "tag": "主图", "cover_asset_id": "asset-c",
        "thumb_asset_id": "asset-t", "sort_order": 1,
    }
    base.update(overrides)
    return base


# ---- @s1 权限 ----
def test_s1_auth_me_and_admin_gate(client: TestClient) -> None:
    r = client.get("/api/auth/me", headers=_hdr("cmsadmin"))
    assert r.status_code == 200 and r.json()["is_admin"] is True
    r = client.get("/api/auth/me", headers=_hdr("demo"))
    assert r.status_code == 200 and r.json()["is_admin"] is False
    assert client.post("/api/admin/campaigns", json=_campaign(), headers=_hdr("demo")).status_code == 403
    assert client.get("/api/admin/audit", headers=_hdr("demo")).status_code == 403


# ---- @s2 @s3 创建/发布/公开读过滤 ----
def test_s2_public_read_only_published_in_window(client: TestClient) -> None:
    created = client.post("/api/admin/campaigns", json=_campaign(), headers=_hdr("cmsadmin"))
    assert created.status_code == 200, created.text
    cid = created.json()["id"]
    # draft 不出现在公开读
    active_ids = lambda: [i["id"] for i in client.get("/api/campaigns/active").json()["items"]]
    assert cid not in active_ids()
    client.post(f"/api/admin/campaigns/{cid}/publish", headers=_hdr("cmsadmin"))
    assert cid in active_ids()
    item = [i for i in client.get("/api/campaigns/active").json()["items"] if i["id"] == cid][0]
    assert "created_by" not in item
    # 过期的不出现
    client.put(f"/api/admin/campaigns/{cid}", json={"end_at": time.time() - 10}, headers=_hdr("cmsadmin"))
    assert cid not in active_ids()


def test_s2_materials_published_and_category_filter(client: TestClient) -> None:
    c1 = client.post("/api/admin/materials", json=_material(), headers=_hdr("cmsadmin")).json()["id"]
    c2 = client.post("/api/admin/materials", json=_material(category="美妆", title="精华"),
                     headers=_hdr("cmsadmin")).json()["id"]
    client.post(f"/api/admin/materials/{c1}/publish", headers=_hdr("cmsadmin"))
    client.post(f"/api/admin/materials/{c2}/publish", headers=_hdr("cmsadmin"))
    assert len(client.get("/api/materials").json()["items"]) == 2
    assert len(client.get("/api/materials?category=美妆").json()["items"]) == 1


# ---- @s4 diff 审计 ----
def test_s4_audit_records_field_diff(client: TestClient) -> None:
    cid = client.post("/api/admin/campaigns", json=_campaign(), headers=_hdr("cmsadmin")).json()["id"]
    client.put(f"/api/admin/campaigns/{cid}", json={"title": "双十一"}, headers=_hdr("cmsadmin"))
    audit = client.get("/api/admin/audit", headers=_hdr("cmsadmin")).json()["items"]
    updates = [a for a in audit if a["action"] == "update" and a["target_id"] == cid]
    assert updates, audit
    diff = updates[0]["detail"]
    assert diff["title"] == {"from": "年货节", "to": "双十一"}
    assert updates[0]["actor"] == "cmsadmin"


# ---- @s5 软删 ----
def test_s5_delete_is_soft(client: TestClient) -> None:
    cid = client.post("/api/admin/materials", json=_material(), headers=_hdr("cmsadmin")).json()["id"]
    client.post(f"/api/admin/materials/{cid}/publish", headers=_hdr("cmsadmin"))
    ids = lambda: [i["id"] for i in client.get("/api/materials").json()["items"]]
    assert cid in ids()
    r = client.delete(f"/api/admin/materials/{cid}", headers=_hdr("cmsadmin"))
    assert r.status_code == 200
    assert cid not in ids()
    from app.core.db import session_scope
    from app.models import Material
    with session_scope() as s:
        assert s.query(Material).filter(Material.id == cid).one().status == "archived"


# ---- 白名单字段 + 非法状态 ----
def test_c3_immutable_fields_and_bad_status(client: TestClient) -> None:
    cid = client.post("/api/admin/campaigns", json=_campaign(), headers=_hdr("cmsadmin")).json()["id"]
    r = client.put(f"/api/admin/campaigns/{cid}",
                   json={"created_by": "hacker", "status": "bogus"}, headers=_hdr("cmsadmin"))
    assert r.status_code in (400, 422)  # Pydantic extra=forbid → 422；显式拒绝 → 400


# ---- @s7 MinIO 上传：真置 mock 客户端，断言 asset_id + 审计 + SVG 拒绝 ----
def test_s7_upload_asset_id_and_audit(client: TestClient, sample_image_bytes, monkeypatch) -> None:
    import re
    from app.core import db

    class _FakeMinio:
        def put_object(self, bucket, name, data, length, content_type=None):
            assert bucket and name and length > 0
    monkeypatch.setattr(db, "get_minio", lambda: _FakeMinio())

    r = client.post("/api/admin/assets", files={"file": ("x.png", sample_image_bytes, "image/png")},
                    headers=_hdr("cmsadmin"))
    assert r.status_code == 200, r.text
    asset_id = r.json()["asset_id"]
    assert re.fullmatch(r"cms-[0-9a-f]{32}", asset_id)
    assert not asset_id.startswith("/templates-real/")
    audits = client.get("/api/admin/audit", headers=_hdr("cmsadmin")).json()["items"]
    assert any(a["action"] == "upload" and a["target_id"] == asset_id for a in audits)


def test_s7_svg_upload_rejected(client: TestClient, monkeypatch) -> None:
    from app.core import db

    class _FakeMinio:
        def put_object(self, *a, **k):
            raise AssertionError("SVG 不应被写入 MinIO")
    monkeypatch.setattr(db, "get_minio", lambda: _FakeMinio())
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    r = client.post("/api/admin/assets", files={"file": ("x.svg", svg, "image/svg+xml")},
                    headers=_hdr("cmsadmin"))
    assert r.status_code == 415


def test_s5_archived_asset_not_publicly_readable(client: TestClient, monkeypatch) -> None:
    """M1：软删后 asset 不得再被公开读（即使 MinIO 仍有对象）。"""
    from app.core import db

    calls = {"get": 0}
    class _Obj:
        headers = {"Content-Type": "image/jpeg"}
        def read(self): return buf.getvalue()
    class _FakeMinio:
        def put_object(self, bucket, name, data, length, content_type=None): pass
        def get_object(self, bucket, name):
            calls["get"] += 1
            return _Obj()
    monkeypatch.setattr(db, "get_minio", lambda: _FakeMinio())
    from PIL import Image
    import io
    buf = io.BytesIO(); Image.new("RGB", (20, 20), "red").save(buf, "JPEG")
    aid = client.post("/api/admin/assets", files={"file": ("x.jpg", buf.getvalue(), "image/jpeg")},
                      headers=_hdr("cmsadmin")).json()["asset_id"]
    mid = client.post("/api/admin/materials", json=_material(cover_asset_id=aid, thumb_asset_id=aid),
                      headers=_hdr("cmsadmin")).json()["id"]
    client.post(f"/api/admin/materials/{mid}/publish", headers=_hdr("cmsadmin"))
    assert client.get(f"/api/cms/assets/{aid}").status_code == 200  # 发布态：放行
    assert calls["get"] == 1
    client.delete(f"/api/admin/materials/{mid}", headers=_hdr("cmsadmin"))
    assert client.get(f"/api/cms/assets/{aid}").status_code == 404  # 归档后：拒绝，且不再读 MinIO
    assert calls["get"] == 1


def test_s4_create_audit_uses_diff_format(client: TestClient) -> None:
    cid = client.post("/api/admin/materials", json=_material(), headers=_hdr("cmsadmin")).json()["id"]
    audit = [a for a in client.get("/api/admin/audit", headers=_hdr("cmsadmin")).json()["items"]
             if a["action"] == "create" and a["target_id"] == cid][0]
    assert audit["detail"]["title"] == {"from": None, "to": "礼盒主图"}
