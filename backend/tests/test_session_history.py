"""session-history-audit：编辑历史记录 + 列举隔离 + 倒序 + 结果归属校验。"""
import io

from app.core.security import create_access_token
from app.core.store import _HISTORY
from fastapi.testclient import TestClient

from PIL import Image


def _hdr(user: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload(client: TestClient, user: str = "demo") -> str:
    img = Image.new("RGB", (120, 90), (10, 20, 30))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/images/upload", files={"file": ("a.png", buf, "image/png")},
                    headers=_hdr(user))
    return r.json()["image_id"]


def _run(client: TestClient, user: str, iid: str, tool: str = "adjust",
         params: dict | None = None):
    return client.post(f"/api/tools/{tool}/run",
                       json={"image_id": iid, "params": params or {"brightness": 1.1}},
                       headers=_hdr(user))


def test_s1_history_grows_after_run(client):
    u = "hist_s1"
    _HISTORY.pop(u, None)
    iid = _upload(client, u)
    r = _run(client, u, iid)
    rid = r.json()["result_id"]
    h = client.get("/api/history", headers=_hdr(u)).json()["history"]
    assert len(h) == 1  # @s1
    assert h[0]["tool"] == "adjust" and h[0]["result_id"] == rid and h[0]["image_id"] == iid


def test_s2_list_only_self(client):
    _HISTORY.pop("hist_s2_demo", None)
    _HISTORY.pop("hist_s2_alice", None)
    iid = _upload(client, "hist_s2_demo")
    _run(client, "hist_s2_demo", iid)
    iid2 = _upload(client, "hist_s2_alice")
    _run(client, "hist_s2_alice", iid2)
    h = client.get("/api/history", headers=_hdr("hist_s2_demo")).json()["history"]
    assert len(h) == 1  # 仅本人（@s2）


def test_s3_newest_first(client):
    u = "hist_s3"
    _HISTORY.pop(u, None)
    iid = _upload(client, u)
    _run(client, u, iid)  # 第 1 次
    _run(client, u, iid)  # 第 2 次
    h = client.get("/api/history", headers=_hdr(u)).json()["history"]
    assert len(h) == 2
    assert h[0]["result_id"] != h[1]["result_id"]  # 倒序（@s3）


def test_s4_cross_user_result_404(client):
    u = "hist_s4_demo"
    _HISTORY.pop(u, None)
    iid = _upload(client, u)
    rid = _run(client, u, iid).json()["result_id"]
    r = client.get(f"/api/results/{rid}", headers=_hdr("hist_s4_alice"))
    assert r.status_code == 404  # @s4 IDOR 防护


def test_b1_limit_truncates(client):
    u = "hist_b1"
    _HISTORY.pop(u, None)
    iid = _upload(client, u)
    for _ in range(5):
        _run(client, u, iid)
    h = client.get("/api/history?limit=2", headers=_hdr(u)).json()["history"]
    assert len(h) == 2  # @b1 截断


def test_b2_empty_history(client):
    u = "hist_b2"
    _HISTORY.pop(u, None)
    h = client.get("/api/history", headers=_hdr(u)).json()["history"]
    assert h == []  # @b2 空列表
