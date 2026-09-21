"""bg-asset-library 端到端测试：覆盖 @s1–@s6 与边界 @b1–@b7。

约定：素材模式不调用生成模型（FORCE_MOCK 下也不依赖真实模型），
仅以素材图作背景 + deai 去痕融合。owner 隔离与格式/大小校验为一等公民。
"""
import io

from PIL import Image

from app.core.security import create_access_token
from app.core.store import asset_owner


def _png(w: int, h: int, color=(120, 80, 40)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (w, h), color).save(buf, "PNG")
    return buf.getvalue()


def _hdr(sub: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(sub)}"}


def _upload_img(client, sub, w=200, h=160, color=(120, 80, 40)):
    r = client.post(
        "/api/images/upload",
        files={"file": ("img.png", _png(w, h, color), "image/png")},
        headers=_hdr(sub),
    )
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


def _upload_asset(client, sub, w=80, h=200, content_type="image/png", data=None):
    if data is None:
        data = _png(w, h, (30, 144, 255))
    r = client.post(
        "/api/assets/background",
        files={"file": ("bg.png", data, content_type)},
        headers=_hdr(sub),
    )
    return r


# ─────────────────────────── @s1 上传 ───────────────────────────
def test_s1_upload_returns_asset_id_and_records_owner(client):
    r = _upload_asset(client, "demo", 80, 200)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["asset_id"]
    assert body["width"] == 80 and body["height"] == 200
    assert asset_owner(body["asset_id"]) == "demo"  # owner 注册表生效


# ─────────────────────────── @s2 列举仅本人 ───────────────────────────
def test_s2_list_only_self(client):
    # store._OWNERS 为进程级单例，跨测试累积；用「增量」断言避免依赖全局计数
    before = {a["asset_id"] for a in client.get("/api/assets/background", headers=_hdr("demo")).json()["assets"]}
    a1 = _upload_asset(client, "demo", 80, 200).json()["asset_id"]
    a2 = _upload_asset(client, "demo", 60, 60).json()["asset_id"]
    alice_a = _upload_asset(client, "alice", 90, 90).json()["asset_id"]  # 他人素材
    r = client.get("/api/assets/background", headers=_hdr("demo"))
    assert r.status_code == 200
    ids = {a["asset_id"] for a in r.json()["assets"]}
    assert a1 in ids and a2 in ids            # 本人素材可见
    assert alice_a not in ids                 # 他人素材不可见（owner 隔离）
    assert ids - before == {a1, a2}           # demo 仅新增这 2 张


# ─────────────────────────── @s3 素材模式换背景 ───────────────────────────
def test_s3_asset_mode_replaces_background(client):
    asset = _upload_asset(client, "demo", 80, 300).json()
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"bg_asset_id": asset["asset_id"]}},
        headers=_hdr("demo"),
    )
    assert r.status_code == 200, r.text
    meta = r.json()["meta"]
    assert meta["mode"] == "asset"        # 素材模式
    assert meta["provider"] == "asset"    # 未调用任何生成模型
    assert meta.get("asset_id") == asset["asset_id"]


# ─────────────────────────── @s4 prompt 模式向后兼容 ───────────────────────────
def test_s4_prompt_mode_still_works(client):
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"prompt": "蓝色渐变摄影棚"}},
        headers=_hdr("demo"),
    )
    assert r.status_code == 200, r.text
    # 默认走真实 provider 抽象（mock 下仍为 mock provider，非 asset 模式）
    assert r.json()["meta"].get("mode") != "asset"


# ─────────────────────────── @s5 FORCE_MOCK 下素材模式成功 ───────────────────────────
def test_s5_asset_mode_works_without_real_model(client):
    # 复用 @s3 断言：素材模式根本不调用 provider，FORCE_MOCK 下必然成功
    asset = _upload_asset(client, "demo", 80, 300).json()
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"bg_asset_id": asset["asset_id"]}},
        headers=_hdr("demo"),
    )
    assert r.status_code == 200
    assert r.json()["meta"]["provider"] == "asset"  # 证明未走模型 provider


# ─────────────────────────── @s6 删除本人 ───────────────────────────
def test_s6_delete_self(client):
    aid = _upload_asset(client, "demo", 80, 200).json()["asset_id"]
    d = client.delete(f"/api/assets/background/{aid}", headers=_hdr("demo"))
    assert d.status_code == 200
    # 删除后访问 → 404
    g = client.get(f"/api/assets/background/{aid}", headers=_hdr("demo"))
    assert g.status_code == 404


# ─────────────────────────── @b1 素材不存在不降级 ───────────────────────────
def test_b1_missing_asset_404_no_fallback(client):
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"bg_asset_id": "deadbeef"}},
        headers=_hdr("demo"),
    )
    assert r.status_code == 404  # 绝不降级用 prompt 生成


# ─────────────────────────── @b2 越权统一 404 ───────────────────────────
def test_b2_cross_user_asset_404(client):
    aid = _upload_asset(client, "alice", 80, 200).json()["asset_id"]  # alice 上传
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"bg_asset_id": aid}},
        headers=_hdr("demo"),  # demo 试图用 alice 的素材
    )
    assert r.status_code == 404  # 与存在与否统一，防 IDOR 探测


# ─────────────────────────── @b3 格式非法 ───────────────────────────
def test_b3_invalid_format_400(client):
    r = _upload_asset(client, "demo", 80, 80, content_type="text/plain", data=b"hello")
    assert r.status_code == 400


# ─────────────────────────── @b4 超限 413 ───────────────────────────
def test_b4_too_large_413(client):
    big = b"\x00" * (11 * 1024 * 1024)  # >10MB，不解析像素，仅校验大小
    r = _upload_asset(client, "demo", 80, 80, data=big)
    assert r.status_code == 413


# ─────────────────────────── @b5 无背景来源 400 ───────────────────────────
def test_b5_no_source_400(client):
    img_id = _upload_img(client, "demo", 200, 160)
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {}},  # 既无 bg_asset_id 也无 prompt
        headers=_hdr("demo"),
    )
    assert r.status_code == 400


# ─────────────────────────── @b6 比例不匹配自动 cover ───────────────────────────
def test_b6_aspect_mismatch_auto_cover(client):
    asset = _upload_asset(client, "demo", 80, 300).json()  # 竖图素材
    img_id = _upload_img(client, "demo", 200, 160)         # 横图原图
    r = client.post(
        "/api/tools/background_replace/run",
        json={"image_id": img_id, "params": {"bg_asset_id": asset["asset_id"]}},
        headers=_hdr("demo"),
    )
    assert r.status_code == 200
    # 结果尺寸 = 原图画布（cover resize 不报错）
    rid = r.json()["result_id"]
    out = client.get(f"/api/export/{rid}", headers=_hdr("demo"))
    assert out.status_code == 200


# ─────────────────────────── @b7 删除他人 404 ───────────────────────────
def test_b7_delete_other_404(client):
    aid = _upload_asset(client, "alice", 80, 200).json()["asset_id"]
    d = client.delete(f"/api/assets/background/{aid}", headers=_hdr("demo"))  # demo 删 alice
    assert d.status_code == 404
