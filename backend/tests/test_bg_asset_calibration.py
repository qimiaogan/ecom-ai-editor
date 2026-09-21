"""bg-asset-calibration：素材元信息持久化 + 素材模式 blend 可调 + cover 逻辑。"""
import io

from app.core.security import create_access_token
from fastapi.testclient import TestClient

from PIL import Image


def _hdr(user: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload_asset(client: TestClient, user: str = "demo", w: int = 80, h: int = 60,
                 fname: str = "bg.png") -> str:
    img = Image.new("RGB", (w, h), (200, 100, 50))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/assets/background",
                    files={"file": (fname, buf, "image/png")}, headers=_hdr(user))
    return r.json()["asset_id"]


def _run_asset(client: TestClient, user: str, aid: str, blend: float | None = None):
    params = {"bg_asset_id": aid}
    if blend is not None:
        params["blend"] = blend
    src = Image.new("RGB", (120, 90), (10, 20, 30))  # 画布 120x90
    buf = io.BytesIO()
    src.save(buf, "PNG")
    buf.seek(0)
    up = client.post("/api/images/upload", files={"file": ("s.png", buf, "image/png")},
                     headers=_hdr(user))
    iid = up.json()["image_id"]
    return client.post("/api/tools/background_replace/run",
                       json={"image_id": iid, "params": params}, headers=_hdr(user))


def test_s1_asset_meta_persisted(client):
    aid = _upload_asset(client, "cal_s1", fname="my-bg.png")
    items = client.get("/api/assets/background", headers=_hdr("cal_s1")).json()["assets"]
    it = next(x for x in items if x["asset_id"] == aid)
    assert it["filename"] == "my-bg.png"  # @s1 元信息持久化
    assert it["content_type"] == "image/png"


def test_s2_blend_recorded_and_changes_output(client):
    u = "cal_s2"
    aid = _upload_asset(client, u)
    r_full = _run_asset(client, u, aid, blend=1.0)
    r_half = _run_asset(client, u, aid, blend=0.5)
    assert r_full.status_code == 200 and r_half.status_code == 200
    assert r_full.json()["meta"]["blend"] == 1.0  # @b2 默认=1
    assert r_half.json()["meta"]["blend"] == 0.5  # @s2 记录 blend
    assert r_full.json()["result_id"] != r_half.json()["result_id"]  # 不同结果


def test_s3_cover_auto_for_mismatch(client):
    u = "cal_s3"
    aid = _upload_asset(client, u, w=200, h=40)  # 极扁素材
    r = _run_asset(client, u, aid, blend=1.0)
    assert r.status_code == 200
    rid = r.json()["result_id"]
    res = client.get(f"/api/results/{rid}", headers=_hdr(u))
    got = Image.open(io.BytesIO(res.content))
    assert got.size == (120, 90)  # @s3 cover 后尺寸匹配画布


def test_b1_blend_clamp(client):
    u = "cal_b1"
    aid = _upload_asset(client, u)
    r = _run_asset(client, u, aid, blend=2.0)  # 越界 → clamp 1.0
    assert r.status_code == 200
    assert r.json()["meta"]["blend"] == 1.0  # @b1 上限 clamp
    r2 = _run_asset(client, u, aid, blend=-1.0)  # 越界 → clamp 0.0
    assert r2.json()["meta"]["blend"] == 0.0


def test_b2_no_blend_default(client):
    u = "cal_b2"
    aid = _upload_asset(client, u)
    r = _run_asset(client, u, aid)  # 不传 blend
    assert r.status_code == 200
    assert r.json()["meta"]["blend"] == 1.0  # @b2 默认=1（行为不变）
