"""真图层架构契约测试 @t1..@t3。"""
from __future__ import annotations

import io
import json
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core import db, store, true_layers
from app.main import create_app


@pytest.fixture()
def client():
    app = create_app()
    db.init_db()
    return TestClient(app)


def _hdr(user="alice"):
    from app.core.security import create_access_token
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload_image(client: TestClient, user="alice") -> str:
    buf = io.BytesIO()
    Image.new("RGB", (60, 60), "white").save(buf, format="PNG")
    r = client.post("/api/images/upload", files={"file": ("p.png", buf.getvalue(), "image/png")}, headers=_hdr(user))
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


# ---- @t1 真图层模型 ----
def test_t1_document_has_pages_and_rich_layers(client: TestClient) -> None:
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    assert len(doc["pages"]) == 1
    page = doc["pages"][0]
    assert page["width"] == 1080 and page["background"] == "#ffffff"
    base = page["layers"][0]
    for key in ("type", "src", "x", "y", "width", "height", "rotation", "opacity",
                "visible", "locked", "z", "blend"):
        assert key in base, key


def test_t1_flip_fields_persist(client: TestClient) -> None:
    """画布快速翻转必须写进图层文档，导出与画布才不会不一致。"""
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    pages = doc["pages"]
    pages[0]["layers"][0]["flip_h"] = True
    pages[0]["layers"][0]["flip_v"] = True
    r = client.put("/api/layers/document", json={
        "image_id": iid, "revision": doc["revision"], "pages": pages,
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    layer = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()["pages"][0]["layers"][0]
    assert layer["flip_h"] is True and layer["flip_v"] is True


def test_t1_add_layer_is_independent_element(client: TestClient) -> None:
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
        "layer": {"type": "image", "name": "素材1", "src": "res:abc", "x": 10, "y": 20,
                  "width": 100, "height": 80, "rotation": 15, "z": 5},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    layers = r.json()["pages"][0]["layers"]
    assert len(layers) == 2
    added = layers[-1]
    assert added["name"] == "素材1" and added["x"] == 10 and added["rotation"] == 15
    assert added["id"] != "base"


def test_t1_text_style_persists(client: TestClient) -> None:
    """文字素材的字体样式必须随图层一起存取。"""
    iid = _upload_image(client)
    r = client.post("/api/layers/add", json={
        "image_id": iid,
        "layer": {"type": "text", "name": "标题文案", "content": "爆款清仓",
                  "font_family": "微软雅黑", "font_size": 64, "font_weight": "bold",
                  "font_style": "italic", "text_decoration": "underline",
                  "color": "#1664ff", "align": "center"},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    layer = r.json()["pages"][0]["layers"][-1]
    assert layer["font_family"] == "微软雅黑" and layer["font_size"] == 64
    assert layer["font_weight"] == "bold" and layer["font_style"] == "italic"
    assert layer["text_decoration"] == "underline" and layer["color"] == "#1664ff"
    assert layer["align"] == "center"


def test_t1_text_style_rejects_bad_color(client: TestClient) -> None:
    iid = _upload_image(client)
    r = client.post("/api/layers/add", json={
        "image_id": iid, "layer": {"type": "text", "content": "x", "color": "red"},
    }, headers=_hdr())
    assert r.status_code == 422


def test_t_role_inferred_and_persisted(client: TestClient) -> None:
    """图层属性：未指定时按名称/类型推断，显式指定时原样落库，非法值 422。"""
    iid = _upload_image(client)
    cases = [
        ({"type": "text", "name": "文案1", "content": "x"}, "文字"),
        ({"type": "image", "name": "商品位", "src": None}, "商品"),
        ({"type": "image", "name": "模板画面", "src": None}, "背景"),
        ({"type": "image", "name": "品牌LOGO", "src": None}, "LOGO"),
        ({"type": "image", "name": "图层9", "src": None}, "图片"),
        ({"type": "image", "name": "商品位", "src": None, "role": "参与智能配色"}, "参与智能配色"),
    ]
    for layer, expected in cases:
        r = client.post("/api/layers/add", json={"image_id": iid, "layer": layer}, headers=_hdr())
        assert r.status_code == 200, r.text
        assert r.json()["pages"][0]["layers"][-1]["role"] == expected
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    assert [l["role"] for l in doc["pages"][0]["layers"]] == [
        "背景", "文字", "商品", "背景", "LOGO", "图片", "参与智能配色",
    ]
    bad = client.post("/api/layers/add", json={
        "image_id": iid, "layer": {"type": "image", "role": "随便"},
    }, headers=_hdr())
    assert bad.status_code == 422


def test_t_role_backfilled_on_existing_documents(client: TestClient) -> None:
    """旧稿没有 role 字段时读取即推断，供前端按属性过滤；不改 revision。"""
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    from app.models import LayerDocument
    with db.session_scope() as s:
        row = s.query(LayerDocument).filter_by(user="alice", image_id=iid).first()
        pages = json.loads(row.pages_json)
        pages[0]["layers"] = [
            {"id": "g1", "type": "image", "name": "商品1", "z": 0},
            {"id": "g2", "type": "text", "name": "文案1", "z": 1},
        ]
        row.pages_json = json.dumps(pages, ensure_ascii=False)
        rev = row.revision
    got = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    assert [l["role"] for l in got["pages"][0]["layers"]] == ["商品", "文字"]
    assert got["revision"] == rev


def test_t_role_on_template_list_and_apply(client: TestClient) -> None:
    """模板列表与套用结果同样带属性，导入的历史模板无需重灌数据。"""
    iid = _upload_image(client)
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    tpl = next(t for t in items if t["pages"][0]["layers"])
    assert all("role" in l for l in tpl["pages"][0]["layers"])
    r = client.post(f"/api/templates/{tpl['id']}/apply", json={"image_id": iid}, headers=_hdr())
    assert r.status_code == 200, r.text
    assert all("role" in l for l in r.json()["pages"][0]["layers"])


def test_t1_revision_conflict(client: TestClient) -> None:
    iid = _upload_image(client)
    r = client.post("/api/layers/add", json={
        "image_id": iid, "layer": {"type": "text", "content": "hi"}, "revision": 999,
    }, headers=_hdr())
    assert r.status_code == 409


def test_t1_add_layer_hard_cap_409(client: TestClient) -> None:
    """A04：拖放/加层不能无限撑大文档。"""
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    page = dict(doc["pages"][0])
    page["layers"] = [dict(page["layers"][0], id=f"l{i}", z=i) for i in range(100)]
    true_layers.update_document("alice", iid, [page])
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": page["id"],
        "layer": {"type": "text", "content": "overflow"},
    }, headers=_hdr())
    assert r.status_code == 409, r.text


def test_t1_update_document_rejects_101_layers(client: TestClient) -> None:
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    page = dict(doc["pages"][0])
    page["layers"] = [dict(page["layers"][0], id=f"l{i}", z=i) for i in range(101)]
    with pytest.raises(ValueError, match="100"):
        true_layers.update_document("alice", iid, [page])


def test_t1_owner_isolated(client: TestClient) -> None:
    iid = _upload_image(client, "alice")
    assert client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr("bob")).status_code == 404


def test_t1_legacy_migration(client: TestClient) -> None:
    """旧四字段 layers_json 自动迁移为页面层组。"""
    iid = _upload_image(client)
    client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr())
    from app.models import LayerDocument
    with db.session_scope() as s:
        row = s.query(LayerDocument).filter_by(user="alice", image_id=iid).first()
        row.layers_json = json.dumps([
            {"id": "base", "visible": True, "locked": False, "opacity": 1.0},
            {"id": "result-old", "visible": True, "locked": False, "opacity": 0.5},
        ])
        row.pages_json = None
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    assert len(doc["pages"][0]["layers"]) == 2
    assert doc["pages"][0]["layers"][1]["src"] == "result-old"
    assert doc["pages"][0]["layers"][1]["opacity"] == 0.5


# ---- @t2 模板层组 ----
def test_t2_system_templates_have_three_layers(client: TestClient) -> None:
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    sys_tpls = [t for t in items if t["owner"] == "__system__"]
    assert len(sys_tpls) >= 2
    for t in sys_tpls:
        layers = t["pages"][0]["layers"]
        assert len(layers) >= 3
        assert {l["type"] for l in layers} >= {"image", "text"}

def test_t2_layered_promo_template_has_real_image_sources(client: TestClient) -> None:
    """模板=拆好图层的图：必须含多张真实图片层与文字层。"""
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    tpl = next((t for t in items if t["name"] == "灭菌促销主图"), None)
    assert tpl is not None, "缺少内置分层模板"
    layers = tpl["pages"][0]["layers"]
    assert len(layers) >= 6
    images = [l for l in layers if l["type"] == "image" and l["src"]]
    texts = [l for l in layers if l["type"] == "text" and l["content"]]
    assert len(images) >= 3 and len(texts) >= 3
    assert all(str(l["src"]).startswith("/") for l in images)


def test_t2_ling_templates_are_layered_and_stable(client: TestClient) -> None:
    """参考羚珑生成的模板必须是可独立拖动的图片层 + 文字层。"""
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    expected = {"广告banner", "营销海报", "商品卡片", "直播封面图"}
    ling = [t for t in items if t["name"] in expected]
    assert len(ling) == len(expected)
    for tpl in ling:
        layers = tpl["pages"][0]["layers"]
        assert len(layers) >= 5
        images = [l for l in layers if l["type"] == "image" and l.get("src")]
        texts = [l for l in layers if l["type"] == "text" and l.get("content")]
        assert len(images) >= 2 and len(texts) >= 3
        assert all(str(l["src"]).startswith("/") for l in images)
        assert all({"font_family", "font_size", "color", "align"} <= set(l) for l in texts)
    before = {t["id"] for t in ling}
    client.get("/api/templates", headers=_hdr())
    again = {t["id"] for t in client.get("/api/templates", headers=_hdr()).json()["items"]
             if t["name"] in expected}
    assert before == again


def test_t2_ling_template_can_apply(client: TestClient) -> None:
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    tpl = next(t for t in items if t["name"] == "广告banner")
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    applied = client.post(f"/api/templates/{tpl['id']}/apply", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
    }, headers=_hdr())
    assert applied.status_code == 200, applied.text
    assert len(applied.json()["pages"][0]["layers"]) >= 5


def test_t2_apply_template_is_not_billed_as_ai_tool(client: TestClient) -> None:
    """套用模板是纯数据复制（无 AI 算力），配额耗尽时仍应可用。

    回归：apply_template 误调 consume_quota，用户套几次模板就把免费额度耗尽 → 429。
    """
    user = f"quota-apply-{uuid.uuid4().hex[:8]}"
    # 先把该用户今日配额耗尽（free 档 100）。
    for _ in range(100):
        assert store.consume_quota(user, 1)
    assert not store.consume_quota(user, 1)  # 确认已耗尽
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    tpl = next(t for t in items if t["name"] == "广告banner")
    iid = _upload_image(client, user)
    doc = client.get("/api/layers/document",
                     params={"image_id": iid}, headers=_hdr(user)).json()
    applied = client.post(f"/api/templates/{tpl['id']}/apply", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
    }, headers=_hdr(user))
    assert applied.status_code == 200, applied.text
    assert len(applied.json()["pages"][0]["layers"]) >= 5


def test_t2_missing_system_template_is_restored(client: TestClient) -> None:
    """新增一个内置模板后，已有内置模板仍在时应补插而不是漏掉。"""
    from app.models import Template
    items = client.get("/api/templates", headers=_hdr()).json()["items"]
    target = next(t["id"] for t in items if t["owner"] == "__system__")
    with db.session_scope() as s:
        s.query(Template).filter(Template.id == target).delete()
    restored = client.get("/api/templates", headers=_hdr()).json()["items"]
    assert any(t["id"] == target for t in restored)


def test_t2_template_apply_deep_copies_layers(client: TestClient) -> None:
    pages = [true_layers.default_page()]
    pages[0]["layers"] = [
        true_layers.new_layer(type="image", name="商品", src="res:x", x=10, z=0),
        true_layers.new_layer(type="text", name="标题", content="新品", x=20, z=1),
    ]
    created = client.post("/api/templates", json={"name": "促销模板", "pages": pages}, headers=_hdr()).json()
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    applied = client.post(f"/api/templates/{created['id']}/apply", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
    }, headers=_hdr())
    assert applied.status_code == 200, applied.text
    layers = applied.json()["pages"][0]["layers"]
    assert len(layers) == 2
    assert {l["type"] for l in layers} == {"image", "text"}
    assert all(l["id"] != p["id"] for l in layers for p in pages[0]["layers"])


def test_t2_template_apply_add_page_appends_without_touching_existing(client: TestClient) -> None:
    page = true_layers.default_page()
    page["name"] = "新页面"
    page["layers"] = [true_layers.new_layer(type="text", name="新页文案", content="新页", x=10, z=0)]
    tpl = client.post("/api/templates", json={"name": "单页模板", "pages": [page]}, headers=_hdr()).json()
    iid = _upload_image(client)
    before = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    r = client.post(f"/api/templates/{tpl['id']}/apply", json={
        "image_id": iid, "mode": "add_page",
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    pages = r.json()["pages"]
    assert len(pages) == len(before["pages"]) + 1
    assert pages[0]["id"] == before["pages"][0]["id"]
    assert any(l.get("content") == "新页" for l in pages[-1]["layers"])


def test_t2_template_apply_replace_all_pages(client: TestClient) -> None:
    p1, p2 = true_layers.default_page(), true_layers.default_page()
    p1["name"], p2["name"] = "模板页1", "模板页2"
    p2["layers"] = [true_layers.new_layer(type="text", name="模板页2文案", content="第二页", x=10, z=0)]
    tpl = client.post("/api/templates", json={"name": "整套模板", "pages": [p1, p2]}, headers=_hdr()).json()
    iid = _upload_image(client)
    before = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    r = client.post(f"/api/templates/{tpl['id']}/apply", json={
        "image_id": iid, "mode": "replace_all",
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    pages = r.json()["pages"]
    assert [p["name"] for p in pages] == ["模板页1", "模板页2"]
    assert all(p["id"] != old["id"] for p in pages for old in before["pages"])
    assert any(l.get("content") == "第二页" for l in pages[1]["layers"])


def test_t2_template_owner_isolated(client: TestClient) -> None:
    tpl = client.post("/api/templates", json={"name": "私密", "pages": [true_layers.default_page()]},
                      headers=_hdr("alice")).json()
    iid = _upload_image(client, "bob")
    assert client.post(f"/api/templates/{tpl['id']}/apply", json={"image_id": iid},
                       headers=_hdr("bob")).status_code == 404


def test_t2_malicious_page_rejected(client: TestClient) -> None:
    iid = _upload_image(client)
    r = client.put("/api/layers/document", json={
        "image_id": iid,
        "pages": [{"width": 10**9, "height": 10**9, "layers": []}],
    }, headers=_hdr())
    assert r.status_code == 422



# ---- @t3 合成导出 ----
def test_t3_composite_merges_visible_layers(client: TestClient) -> None:
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    client.post("/api/layers/add", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
        "layer": {"type": "text", "name": "文字", "content": "SALE", "x": 5, "y": 5, "z": 9},
    }, headers=_hdr())
    r = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr())
    assert r.status_code == 200, r.text
    rid = r.json()["result_id"]
    assert store.get_bytes(f"res:{rid}")


def test_t3_composite_accepts_friendly_asset_id(client: TestClient) -> None:
    """我的空间素材 ref_asset_id 可能是友好名，图层引用它时合成不能 404。"""
    iid = _upload_image(client)
    page = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()["pages"][0]
    buf = io.BytesIO()
    Image.new("RGBA", (40, 40), (10, 20, 30, 255)).save(buf, format="PNG")
    src = "new-year-gift"
    store.put_bytes(src, buf.getvalue(), owner="alice")
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": page["id"],
        "layer": {"type": "image", "name": "友好素材", "src": src,
                  "x": 0, "y": 0, "width": 40, "height": 40, "z": 9},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/preview", json={"image_id": iid}, headers=_hdr())
    assert out.status_code == 200, out.text


def test_t3_preview_returns_png_without_quota(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """整图预览只合成当前页给画布看：返回 PNG 字节，且不扣 AI 配额。"""
    from app.api import routes_true_layers as routes_tl

    iid = _upload_image(client)
    calls: list[tuple[str, int]] = []
    monkeypatch.setattr(routes_tl.store, "consume_quota", lambda u, n=1: calls.append((u, n)) or True)
    r = client.post("/api/layers/preview", json={"image_id": iid}, headers=_hdr())
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("image/png")
    assert Image.open(io.BytesIO(r.content)).size == (1080, 1080)
    assert calls == [], "预览不应消耗导出配额"


def test_t3_composite_format_and_blend(client: TestClient) -> None:
    iid = _upload_image(client)
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": doc["pages"][0]["id"],
        "layer": {"type": "text", "name": "混合文字", "content": "X", "x": 5, "y": 5,
                  "width": 100, "height": 40, "rotation": 30, "blend": "multiply", "z": 9},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/composite", json={"image_id": iid, "format": "JPEG"}, headers=_hdr())
    assert out.status_code == 200, out.text
    assert out.json()["result_id"]
    assert client.post("/api/layers/composite", json={"image_id": iid, "format": "GIF"}, headers=_hdr()).status_code == 422
    # 像素断言：multiply + rotation 文字层不得把整幅染黑（错误实现会把透明区变黑块）。
    png = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr()).json()
    pim = Image.open(io.BytesIO(store.get_bytes(f"res:{png['result_id']}"))).convert("RGB")
    rgb = pim.tobytes()
    black = sum(1 for i in range(0, len(rgb), 3) if rgb[i:i + 3] == b"\x00\x00\x00")
    assert black < 500, f"multiply 透明区被污染成黑块：{black} 像素"
    assert pim.getpixel((1000, 1000)) == (255, 255, 255), "multiply 旋转层污染背景"


def test_t3_composite_pixel_semantics(client: TestClient) -> None:
    """opacity=0.5 必须把实心黑块混成灰（不得残留纯黑），透明区保持白底。"""
    iid = _upload_image(client)
    page = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()["pages"][0]
    # 实心黑块（alpha=255 核心）才能让 pure_black==0 区分 opacity 0.5 与 1.0；
    # 抗锯齿字形 "X" 没有实心核心，两态都无纯黑，是恒真断言（第三轮 blocker 根因）。
    buf = io.BytesIO()
    Image.new("RGBA", (60, 60), (0, 0, 0, 255)).save(buf, format="PNG")
    src = f"bg-asset:{uuid.uuid4().hex}"
    store.put_bytes(src, buf.getvalue(), owner="alice")
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": page["id"],
        "layer": {"type": "image", "name": "半透明块", "src": src,
                  "x": 100, "y": 100, "width": 60, "height": 60,
                  "opacity": 0.5, "blend": "normal", "z": 9},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr()).json()
    im = Image.open(io.BytesIO(store.get_bytes(f"res:{out['result_id']}"))).convert("RGB")
    rgb = im.tobytes()
    total = len(rgb) // 3
    pure_black = sum(1 for i in range(0, len(rgb), 3) if rgb[i:i + 3] == b"\x00\x00\x00")
    gray = sum(1 for i in range(0, len(rgb), 3)
               if 0 < rgb[i] < 255 and rgb[i] == rgb[i + 1] == rgb[i + 2])
    white = sum(1 for i in range(0, len(rgb), 3) if rgb[i:i + 3] == b"\xff\xff\xff")
    # opacity 退回 1.0 时实心黑块会留下约 3600 个纯黑像素，必须被 pure_black==0 抓到。
    assert pure_black == 0, f"opacity 未生效：出现 {pure_black} 个纯黑像素（半透明黑块应为灰）"
    assert gray >= 3000, f"opacity 未生效：灰像素仅 {gray}（60x60 黑块按 50% 混白底应约 3600 灰）"
    assert white >= total * 0.9, f"透明区域被污染：纯白仅 {white}/{total}"


def test_t3_composite_honors_flip_h(client: TestClient) -> None:
    """画布镜像与导出必须一致：flip_h 的图层在合成结果里左右对调。"""
    iid = _upload_image(client)
    page = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()["pages"][0]
    tile = Image.new("RGBA", (60, 60))
    for x in range(60):
        for y in range(60):
            tile.putpixel((x, y), (255, 0, 0, 255) if x < 30 else (0, 0, 255, 255))
    buf = io.BytesIO()
    tile.save(buf, format="PNG")
    src = f"bg-asset:{uuid.uuid4().hex}"
    store.put_bytes(src, buf.getvalue(), owner="alice")
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": page["id"],
        "layer": {"type": "image", "name": "镜像块", "src": src,
                  "x": 100, "y": 100, "width": 60, "height": 60,
                  "flip_h": True, "z": 9},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr()).json()
    im = Image.open(io.BytesIO(store.get_bytes(f"res:{out['result_id']}"))).convert("RGB")
    assert im.getpixel((110, 130)) == (0, 0, 255), "flip_h 未生效：左侧仍是红色"
    assert im.getpixel((150, 130)) == (255, 0, 0), "flip_h 未生效：右侧仍是蓝色"


@pytest.mark.parametrize("blend,expected_solid", [
    ("normal", (128, 128, 128)),
    ("multiply", (128, 128, 128)),
    ("screen", (255, 255, 255)),
    ("overlay", (255, 255, 255)),
])
def test_t3_composite_blend_pixel_semantics(client: TestClient, blend: str,
                                             expected_solid: tuple[int, int, int]) -> None:
    """blend 必须真改变像素：白底上 screen/overlay 把灰变白；透明半边不得被污染成黑块。"""
    iid = _upload_image(client)
    page = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()["pages"][0]
    # 左半灰(128)不透明、右半全透明的 RGBA 图，避开上传/取整边界采样。
    buf = io.BytesIO()
    tile = Image.new("RGBA", (60, 60), (0, 0, 0, 0))
    for tx in range(30):
        for ty in range(60):
            tile.putpixel((tx, ty), (128, 128, 128, 255))
    tile.save(buf, format="PNG")
    src = f"bg-asset:{uuid.uuid4().hex}"
    store.put_bytes(src, buf.getvalue(), owner="alice")
    r = client.post("/api/layers/add", json={
        "image_id": iid, "page_id": page["id"],
        "layer": {"type": "image", "name": "混合图", "src": src,
                  "x": 100, "y": 100, "width": 60, "height": 60, "blend": blend, "z": 9},
    }, headers=_hdr())
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr()).json()
    result = Image.open(io.BytesIO(store.get_bytes(f"res:{out['result_id']}"))).convert("RGB")
    # 不透明半边：normal/multiply 保持灰；screen/overlay 在白底上变白。blend 未执行则 screen/overlay 仍是灰 → 失败。
    assert result.getpixel((115, 130)) == expected_solid, f"blend={blend} 未生效"
    # 透明半边：错误实现（不带 mask 直接 multiply RGBA(0,0,0)）会污染成黑块。
    assert result.getpixel((145, 130)) == (255, 255, 255), f"blend={blend} 透明区被污染"
    # 远离图层：任何 blend 下都保持白底。
    assert result.getpixel((1000, 1000)) == (255, 255, 255), f"blend={blend} 背景被污染"


def _put_remote_src_doc(client: TestClient, iid: str, src: str):
    doc = client.get("/api/layers/document", params={"image_id": iid}, headers=_hdr()).json()
    return client.put("/api/layers/document", json={
        "image_id": iid, "revision": doc["revision"], "pages": [{
            "width": 200, "height": 200,
            "layers": [{"type": "image", "name": "远程", "src": src,
                        "x": 0, "y": 0, "width": 30, "height": 30, "z": 1}],
        }],
    }, headers=_hdr())


def test_t3_composite_remote_cdn_layer_src(client: TestClient) -> None:
    """任务 143：真实模板图层 src 是京东 CDN 远程 URL，合成必须支持（白名单域名）。"""
    iid = _upload_image(client)
    buf = io.BytesIO()
    Image.new("RGBA", (30, 30), (255, 0, 0, 255)).save(buf, format="PNG")
    # monkeypatch 白名单域名的实际下载，避免测试依赖外网
    from app.api import routes_true_layers as rtl
    original = getattr(rtl, "_fetch_remote_image", None)
    rtl._fetch_remote_image = lambda url: buf.getvalue()
    try:
        r = _put_remote_src_doc(client, iid, "https://img14.360buyimg.com/imgzone/jfs/t1/a.png")
        assert r.status_code == 200, r.text
        out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr())
        assert out.status_code == 200, out.text
    finally:
        rtl._fetch_remote_image = original


@pytest.mark.parametrize("bad_url", [
    "http://127.0.0.1:8000/health",
    "https://evil.example.com/x.png",
    "https://img14.360buyimg.com.evil.com/x.png",
    "file:///etc/passwd",
])
def test_t3_composite_rejects_ssrf_remote_src(client: TestClient, bad_url: str) -> None:
    """安全：远程图层 src 必须白名单域名，杜绝 SSRF/本地文件读取。"""
    iid = _upload_image(client)
    r = _put_remote_src_doc(client, iid, bad_url)
    assert r.status_code == 200, r.text
    out = client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr())
    assert out.status_code in (400, 404), f"{bad_url} 未被拒绝"


def test_t3_composite_rejects_foreign_layer_src(client: TestClient) -> None:
    """安全：合成不得读取他人 result 作为图层内容。"""
    from app.core import store
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), "red").save(buf, format="PNG")
    secret_id = uuid.uuid4().hex
    store.put_bytes(f"res:{secret_id}", buf.getvalue(), owner="bob")
    iid = _upload_image(client, "alice")
    # 裸 id 双候选攻击：受害者占 res:，攻击者占 bg-asset:，不得因任一候选放行而读到受害者图。
    client.post("/api/layers/add", json={
        "image_id": iid, "layer": {"type": "image", "name": "窃取", "src": secret_id},
    }, headers=_hdr("alice"))
    assert client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr("alice")).status_code == 404
    # 前缀明确指向他人对象同样 404。
    r = client.put("/api/layers/document", json={
        "image_id": iid, "pages": [{
            "width": 200, "height": 200,
            "layers": [{"type": "image", "name": "窃取", "src": f"res:{secret_id}"}],
        }],
    }, headers=_hdr("alice"))
    assert r.status_code == 200
    assert client.post("/api/layers/composite", json={"image_id": iid}, headers=_hdr("alice")).status_code == 404


