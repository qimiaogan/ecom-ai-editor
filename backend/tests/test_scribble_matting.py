"""笔画智能抠图契约测试 @sc1..@sc3。"""
from __future__ import annotations

import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core import db, store, true_layers
from app.edits import segment
from app.main import create_app


@pytest.fixture()
def client():
    app = create_app()
    db.init_db()
    return TestClient(app)


def _hdr(user="alice"):
    from app.core.security import create_access_token
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _two_tone_image() -> Image.Image:
    """左半红（主体）、右半白（背景），便于断言笔画种子真改变分割。"""
    im = Image.new("RGB", (120, 60), "white")
    for x in range(60):
        for y in range(60):
            im.putpixel((x, y), (220, 30, 30))
    return im


def _upload(client: TestClient, im: Image.Image, user="alice") -> str:
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    r = client.post("/api/images/upload", files={"file": ("p.png", buf.getvalue(), "image/png")}, headers=_hdr(user))
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


# ---- @sc1 笔画种子分割 ----
def test_sc1_scribble_mask_strokes_change_segmentation() -> None:
    im = _two_tone_image()
    # 前景笔刷涂左半红区，背景笔刷涂右半白区。
    fg = [(15, 30, 8, 1), (45, 30, 8, 1)]
    bg = [(90, 30, 8, 0), (110, 30, 8, 0)]
    mask = segment.scribble_mask(im, fg + bg)
    assert mask.size == im.size
    px = mask.load()
    left = sum(px[x, y] for x in range(0, 30) for y in range(20, 40)) / (30 * 20)
    right = sum(px[x, y] for x in range(80, 120) for y in range(20, 40)) / (40 * 20)
    assert left > 200, f"前景笔画区域应判为主体，实际 {left}"
    assert right < 40, f"背景笔画区域应判为背景，实际 {right}"


def test_sc1_scribble_mask_reversed_strokes_flip() -> None:
    """mutation 锁：把 label 语义颠倒，分割结果必须翻转。"""
    im = _two_tone_image()
    normal = segment.scribble_mask(im, [(15, 30, 8, 1), (90, 30, 8, 0)])
    reversed_ = segment.scribble_mask(im, [(15, 30, 8, 0), (90, 30, 8, 1)])
    a, b = normal.load(), reversed_.load()
    assert a[15, 30] > b[15, 30] + 100, "前景笔画没让该点更可能是主体"
    assert b[90, 30] > a[90, 30] + 100, "背景笔画没让该点更可能是背景"


def test_sc1_scribble_mask_empty_falls_back() -> None:
    im = _two_tone_image()
    m = segment.scribble_mask(im, [])
    assert m.size == im.size
    assert set(m.tobytes()) <= {0, 255}


# ---- @sc2 拆层端点写回 ----
def test_sc2_matting_writes_two_independent_layers(client: TestClient) -> None:
    iid = _upload(client, _two_tone_image())
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    page = doc["pages"][0]
    r = client.post("/api/layers/matting", json={
        "image_id": iid, "page_id": page["id"],
        "strokes": [[15, 30, 8, 1], [90, 30, 8, 0]], "feather": 2,
        "revision": doc["revision"],
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    layers = r.json()["pages"][0]["layers"]
    assert len(layers) == len(page["layers"]) + 2
    names = [l["name"] for l in layers]
    assert any("主体" in n for n in names) and any("背景" in n for n in names)
    subj = next(l for l in layers if "主体" in l["name"])
    bg = next(l for l in layers if "背景" in l["name"] and l.get("src"))
    assert subj["type"] == "image" and subj["src"]
    assert store.get_bytes(subj["src"]) is not None
    assert subj["z"] > bg["z"] > 0
    base = next(l for l in layers if l["id"] == "base")
    assert base["visible"] is False, "原 base 层应隐藏而非删除"
    assert r.json()["revision"] == doc["revision"] + 1


def test_sc2_matting_no_strokes_uses_auto(client: TestClient) -> None:
    iid = _upload(client, _two_tone_image())
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": []}, headers=_hdr())
    assert r.status_code == 200, r.text
    assert len(r.json()["pages"][0]["layers"]) >= 3


# ---- @sc3 安全与边界 ----
def test_sc3_owner_isolated(client: TestClient) -> None:
    iid = _upload(client, _two_tone_image(), "alice")
    assert client.post("/api/layers/matting", json={"image_id": iid, "strokes": []},
                       headers=_hdr("bob")).status_code == 404


def test_sc3_revision_conflict(client: TestClient) -> None:
    iid = _upload(client, _two_tone_image())
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": [], "revision": 999},
                    headers=_hdr())
    assert r.status_code == 409


def test_sc3_invalid_strokes_rejected(client: TestClient) -> None:
    iid = _upload(client, _two_tone_image())
    cases = [
        [[0, 0, 1, 2]],          # label 非法
        [[10 ** 9, 0, 8, 1]],    # 坐标越界
        [[10, 10, 9999, 1]],     # 半径越界
    ]
    for strokes in cases:
        r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": strokes}, headers=_hdr())
        assert r.status_code == 422, (strokes, r.text)
    r = client.post("/api/layers/matting", json={
        "image_id": iid, "strokes": [[1, 1, 2, 1]] * 201,
    }, headers=_hdr())
    assert r.status_code == 422
    for feather in (-1, 17):
        r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": [], "feather": feather},
                        headers=_hdr())
        assert r.status_code == 422, (feather, r.text)


def test_sc3_quota_exhausted_before_expensive_compute(client: TestClient, monkeypatch) -> None:
    """配额不足必须在分割前挡住，防止 429 前跑完 u2net+GrabCut 打满 CPU。"""
    iid = _upload(client, _two_tone_image())
    monkeypatch.setattr(store, "consume_quota", lambda user, n=1, limit=None: False)
    calls = {"n": 0}
    orig = segment.scribble_mask

    def counted(*a, **kw):
        calls["n"] += 1
        return orig(*a, **kw)

    monkeypatch.setattr(segment, "scribble_mask", counted)
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": []}, headers=_hdr())
    assert r.status_code == 429
    assert calls["n"] == 0, "配额不足不应执行昂贵分割"


def test_sc3_revision_conflict_no_orphan_no_quota(client: TestClient, monkeypatch) -> None:
    """revision 冲突必须在扣配额/写对象之前失败，不留孤儿、不吞配额。"""
    iid = _upload(client, _two_tone_image())
    calls = {"n": 0}
    original = store.consume_quota

    def counted(user, n=1, limit=None):
        calls["n"] += 1
        return original(user, n, limit)

    monkeypatch.setattr(store, "consume_quota", counted)
    before_keys = set(store._MEM.keys())
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": [], "revision": 999},
                    headers=_hdr())
    assert r.status_code == 409
    assert calls["n"] == 0, "revision 冲突不应扣配额"
    assert set(store._MEM.keys()) == before_keys, "revision 冲突不应写入任何对象"


def test_sc3_compute_failure_refunds_and_leaves_no_object(client: TestClient, monkeypatch) -> None:
    """计算失败必须退配额、不写对象（mutation 删除 refund 时此测试 FAIL）。"""
    iid = _upload(client, _two_tone_image())
    refunds = {"n": 0}
    orig_refund = store.refund_quota

    def counted_refund(user, n=1):
        refunds["n"] += 1
        return orig_refund(user, n)

    def boom(*a, **kw):
        raise RuntimeError("分割崩溃")

    monkeypatch.setattr(segment, "scribble_mask", boom)
    monkeypatch.setattr(store, "refund_quota", counted_refund)
    before_keys = set(store._MEM.keys())
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": []}, headers=_hdr())
    assert r.status_code == 500
    assert refunds["n"] == 1, "计算失败必须退配额"
    assert set(store._MEM.keys()) == before_keys, "计算失败不得写对象"


def test_sc3_update_conflict_deletes_object_and_refunds(client: TestClient, monkeypatch) -> None:
    """并发抢锁失败必须删孤儿对象 + 退配额（mutation 删除补偿时此测试 FAIL）。"""
    iid = _upload(client, _two_tone_image())
    deleted, refunded = {"n": 0}, {"n": 0}
    orig_delete, orig_refund = store.delete_object, store.refund_quota

    def spy_delete(key, user, asset_id=None):
        deleted["n"] += 1
        return orig_delete(key, user, asset_id)

    def spy_refund(user, n=1):
        refunded["n"] += 1
        return orig_refund(user, n)

    def boom(*a, **kw):
        raise ValueError("revision 冲突")

    monkeypatch.setattr(store, "delete_object", spy_delete)
    monkeypatch.setattr(store, "refund_quota", spy_refund)
    monkeypatch.setattr(true_layers, "update_document", boom)
    before_keys = set(store._MEM.keys())
    r = client.post("/api/layers/matting", json={"image_id": iid, "strokes": []}, headers=_hdr())
    assert r.status_code == 409
    assert deleted["n"] == 1, "抢锁失败必须删除主图层孤儿"
    assert refunded["n"] == 1, "抢锁失败必须退配额"
    assert set(store._MEM.keys()) == before_keys, "抢锁失败后对象集合应恢复原状"


def test_sc3_strokes_mapped_from_page_to_image_coords(client: TestClient, monkeypatch) -> None:
    """笔画坐标从页面系映射到原图像素系，并随降采样同比缩放（大图坐标回归）。"""
    big = Image.new("RGB", (3000, 2000), "white")
    for x in range(1500):
        for y in range(2000):
            big.putpixel((x, y), (220, 30, 30))
    iid = _upload(client, big)
    captured = {}
    orig = segment.scribble_mask

    def spy(img, strokes, base=None):
        captured["size"] = img.size
        captured["strokes"] = strokes
        return orig(img, strokes, base)

    monkeypatch.setattr(segment, "scribble_mask", spy)
    # 页面默认 1080×1080；笔画在页面 (540,270) → 原图 (1500,500) → 降采样 ds=2048/3000
    r = client.post("/api/layers/matting", json={
        "image_id": iid, "strokes": [[540, 270, 10, 1]],
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    assert captured["size"] == (2048, 1365), captured["size"]
    x, y, r = captured["strokes"][0][:3]
    # 期望 x = 540*(3000/1080)*(2048/3000) ≈ 1024; y = 270*(2000/1080)*(2048/3000) ≈ 341
    assert abs(x - 1024) <= 2, x
    assert abs(y - 341) <= 2, y
    # 半径按 min(sx,sy)*ds = min(2.78,1.85)*0.683 ≈ 1.26 缩放：10 → 12
    assert abs(r - 12) <= 1, r


def test_sc2_matting_then_composite_succeeds(client: TestClient) -> None:
    """抠图产物必须能被主按钮「合成导出」正常合成（裸原图 src 兼容）。"""
    iid = _upload(client, _two_tone_image())
    mat = client.post("/api/layers/matting", json={
        "image_id": iid, "strokes": [[15, 30, 8, 1], [90, 30, 8, 0]],
    }, headers=_hdr())
    assert mat.status_code == 200, mat.text
    out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr())
    assert out.status_code == 200, out.text
    rid = out.json()["result_id"]
    assert store.get_bytes(f"res:{rid}") is not None
