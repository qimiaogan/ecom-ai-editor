"""08 @s1–@s4：服务端权威图层文档 / revision / 快照撤销重做。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.core import store
from app.core.security import create_access_token


def _hdr(user: str = "layer-user") -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload(client: TestClient, sample_image_bytes: bytes, user: str = "layer-user") -> str:
    r = client.post("/api/images/upload",
                    files={"file": ("a.png", sample_image_bytes, "image/png")},
                    headers=_hdr(user))
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


def test_s1_document_defaults_and_isolation(client: TestClient, sample_image_bytes: bytes) -> None:
    """每个 image_id 独立文档，默认 base 图层，revision=0。"""
    iid = _upload(client, sample_image_bytes)
    other_iid = _upload(client, sample_image_bytes)
    r = client.get("/api/layers/doc", params={"image_id": iid}, headers=_hdr())
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["revision"] == 0
    assert [x["id"] for x in body["layers"]] == ["base"]
    assert body["history_seq"] == 0
    other = client.get("/api/layers/doc", params={"image_id": other_iid}, headers=_hdr()).json()
    assert other["revision"] == 0


def test_s2_upsert_bumps_revision_and_persists(client: TestClient, sample_image_bytes: bytes) -> None:
    """图层变更 revision +1 并落库；重放/重启后仍可读。"""
    iid = _upload(client, sample_image_bytes)
    payload = {
        "image_id": iid,
        "layers": [
            {"id": "base", "visible": True, "locked": False, "opacity": 1.0},
            {"id": "result-1", "visible": True, "locked": False, "opacity": 0.8},
        ],
    }
    r = client.put("/api/layers/doc", json=payload, headers=_hdr())
    assert r.status_code == 200, r.text
    assert r.json()["revision"] == 1
    again = client.get("/api/layers/doc", params={"image_id": iid}, headers=_hdr()).json()
    assert again["revision"] == 1
    assert again["layers"][1]["opacity"] == 0.8


def test_s3_snapshot_undo_redo_restores_document(client: TestClient, sample_image_bytes: bytes) -> None:
    """工具产出后拍快照；undo/redo 恢复 layers 与 revision。"""
    iid = _upload(client, sample_image_bytes)
    client.put("/api/layers/doc", json={
        "image_id": iid,
        "layers": [{"id": "base", "visible": True, "locked": False, "opacity": 1.0}],
    }, headers=_hdr())
    client.post("/api/layers/snapshot", json={
        "image_id": iid, "result_id": "res-s3-1", "revision": 1,
        "layers": [{"id": "base", "visible": True, "locked": False, "opacity": 1.0},
                   {"id": "res-s3-1", "visible": True, "locked": False, "opacity": 1.0}],
    }, headers=_hdr())
    doc = client.get("/api/layers/doc", params={"image_id": iid}, headers=_hdr()).json()
    assert doc["revision"] == 2 and doc["history_seq"] == 1

    undone = client.post("/api/layers/undo", json={"image_id": iid}, headers=_hdr()).json()
    assert [x["id"] for x in undone["layers"]] == ["base"]
    assert undone["history_seq"] == 0
    redone = client.post("/api/layers/redo", json={"image_id": iid}, headers=_hdr()).json()
    assert [x["id"] for x in redone["layers"]] == ["base", "res-s3-1"]


def test_s4_stale_revision_and_foreign_owner_rejected(client: TestClient, sample_image_bytes: bytes) -> None:
    """旧 revision 的选区/更新必须 409；他人文档不可读写（404）。"""
    iid = _upload(client, sample_image_bytes)
    client.put("/api/layers/doc", json={
        "image_id": iid,
        "layers": [{"id": "base", "visible": True, "locked": False, "opacity": 1.0}],
    }, headers=_hdr())
    r = client.put("/api/layers/doc", json={
        "image_id": iid, "revision": 0,
        "layers": [{"id": "base", "visible": False, "locked": False, "opacity": 1.0}],
    }, headers=_hdr())
    assert r.status_code == 409
    assert client.get("/api/layers/doc", params={"image_id": iid},
                      headers=_hdr("other-user")).status_code == 404


def test_s5_mask_intersection_helper() -> None:
    """layer_id × mask：隐藏/锁定图层不产生可编辑区域。"""
    from app.edits.layers import intersect_mask

    assert intersect_mask(visible=True, locked=False, layer_mask=[1, 1], edit_mask=[1, 0]) == [1, 0]
    assert intersect_mask(visible=False, locked=False, layer_mask=[1, 1], edit_mask=[1, 1]) == [0, 0]
    assert intersect_mask(visible=True, locked=True, layer_mask=[1, 1], edit_mask=[1, 1]) == [0, 0]


def test_s6_document_survives_restart(client: TestClient, sample_image_bytes: bytes) -> None:
    """落库事实：直接查 DB 确认文档与快照存在（等价重启回放）。"""
    from sqlalchemy import text

    from app.core import db

    iid = _upload(client, sample_image_bytes)
    client.put("/api/layers/doc", json={
        "image_id": iid,
        "layers": [{"id": "base", "visible": True, "locked": False, "opacity": 0.5}],
    }, headers=_hdr())
    client.post("/api/layers/snapshot", json={
        "image_id": iid, "result_id": "res-s6", "revision": 1,
        "layers": [{"id": "base", "visible": True, "locked": False, "opacity": 0.5}],
    }, headers=_hdr())
    with db.session_scope() as s:
        doc = s.execute(text(
            "SELECT revision, history_seq FROM layer_document WHERE user=:u AND image_id=:i"
        ), {"u": "layer-user", "i": iid}).one()
        snap = s.execute(text(
            "SELECT seq FROM layer_snapshot WHERE user=:u AND image_id=:i"
        ), {"u": "layer-user", "i": iid}).all()
    assert doc.revision == 2 and doc.history_seq == 1
    assert [r.seq for r in snap] == [0, 1]
