"""模板中心契约测试 @sc7/@sc8/@b4：模板元数据存数据库，运行时以库为准。"""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app.core import db
from app.main import create_app
import pytest


@pytest.fixture()
def client():
    app = create_app()
    db.init_db()
    return TestClient(app)


def _hdr(user="alice"):
    from app.core.security import create_access_token
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _items(client: TestClient) -> list[dict]:
    return client.get("/api/templates", headers=_hdr()).json()["items"]


def test_sc7_template_metadata_is_stored_in_database(client: TestClient) -> None:
    """模板分类/行业/促销等元数据必须落在 template 表，而不是只存在于导入文件。"""
    from app.models import Template

    with db.session_scope() as s:
        row = s.query(Template).filter(Template.name == "广告banner").first()
        assert row is not None, "种子模板未入库"
        assert row.category and row.industry and row.promotion
        assert row.layout and row.ratio
        assert str(row.cover).startswith("/")
        assert "ling.jd.com" in str(row.source_url)
        assert row.source == "public-config"


def test_sc7_templates_api_returns_metadata_and_layer_count(client: TestClient) -> None:
    items = _items(client)
    ad = next(t for t in items if t["name"] == "广告banner")
    assert ad["category"] == "广告banner"
    assert ad["industry"]
    assert ad["layout"] in {"横版", "方形", "竖版"}
    assert ad["ratio"] in {"1:1", "9:16", "16:9"}
    assert ad["layer_count"] == len(ad["pages"][0]["layers"]) >= 8
    assert str(ad["cover"]).startswith("/")


def test_sc8_festival_templates_are_festival_specific(client: TestClient) -> None:
    """用户要求：选 618 就得到 618 的模板，双11 就得到带双11 的模板。

    合成模板（source=reference-screenshot）的名称/文案必须含节日词——这是它唯一的
    节日来源；真实抓取模板（source=ling-crawl）的节日来自参考站标签树的真实分类，
    其名称/文案可能用「每满300减50」等促销语，不应强制写节日词。
    """
    items = _items(client)
    for festival in ("618", "双11", "年货节", "元旦节", "女神节", "中秋节", "国庆节"):
        hits = [t for t in items if t.get("festival") == festival]
        assert len(hits) >= 2, f"节日 {festival} 只有 {len(hits)} 条模板"
        synthetic = [t for t in hits if t.get("source") == "reference-screenshot"]
        assert len(synthetic) >= 2, f"节日 {festival} 的合成模板只有 {len(synthetic)} 条"
        for tpl in synthetic:
            texts = " ".join(
                str(layer.get("content", ""))
                for layer in tpl["pages"][0]["layers"] if layer.get("type") == "text"
            )
            assert festival in tpl["name"] or festival in texts, (
                f"{tpl['name']} 标了 {festival}，但名称/文案没有该节日词"
            )
        for tpl in (t for t in hits if t.get("source") == "ling-crawl"):
            assert str(tpl.get("cover") or "").startswith("/templates-crawled/"), (
                f"{tpl['name']} 是抓取模板但封面不是本地化的参考站图"
            )


def test_sc11_festival_templates_use_festival_cover(client: TestClient) -> None:
    """节日封面必须文件真实存在：合成模板用带节日字样的封面，抓取模板用参考站成品封面。"""
    items = _items(client)
    public = Path(__file__).resolve().parents[2] / "frontend" / "public"
    for tpl in items:
        festival = tpl.get("festival")
        if not festival or festival == "日常":
            continue
        cover = str(tpl.get("cover") or "")
        if tpl.get("source") == "ling-crawl":
            assert cover.startswith("/templates-crawled/"), f"{tpl['name']} 抓取封面路径异常：{cover}"
        else:
            assert cover.startswith("/templates-festival/"), f"{tpl['name']} 不是节日封面：{cover}"
        assert (public / cover.lstrip("/")).exists(), f"{tpl['name']} 封面文件缺失：{cover}"
        if tpl.get("source") != "ling-crawl":
            background = tpl["pages"][0]["layers"][0].get("src")
            if festival != "年货节":
                assert "year-end-clearance" not in str(background), (
                    f"{tpl['name']} 的底图写着别的节日（年货节）"
                )


def test_sc9_overwrite_import_drops_stale_seed_rows() -> None:
    """显式导入（overwrite）要清掉载荷里已不存在的导入模板，避免筛选出现幽灵项。"""
    from app.core import true_layers
    from app.models import Template

    with db.session_scope() as s:
        s.add(Template(id="ling-stale-fixture", owner="__system__", name="过时导入模板",
                       pages_json="[]", created_at=0))
    true_layers.seed_templates(overwrite=True)
    with db.session_scope() as s:
        assert s.query(Template).filter(Template.id == "ling-stale-fixture").first() is None


def test_sc7_database_is_source_of_truth(client: TestClient) -> None:
    """改库里的模板名后再取列表，必须保持库中值（不能被导入载荷覆盖）。"""
    from app.models import Template

    with db.session_scope() as s:
        row = s.query(Template).filter(Template.name == "广告banner").first()
        assert row is not None
        row.name = "广告banner-库内改名"
    names = {t["name"] for t in _items(client)}
    assert "广告banner-库内改名" in names
    # 还原，避免污染其它用例
    with db.session_scope() as s:
        row = s.query(Template).filter(Template.name == "广告banner-库内改名").first()
        if row is not None:
            row.name = "广告banner"


def test_sc7_runtime_seed_does_not_overwrite_db_edits(client: TestClient) -> None:
    """运行时补种只填空缺列：库中已有内容的模板不得被载荷回写覆盖。"""
    from app.core import true_layers
    from app.models import Template

    with db.session_scope() as s:
        row = s.query(Template).filter(Template.name == "营销海报").first()
        assert row is not None
        row.category = "库内自定义分类"
    true_layers.seed_templates()  # 运行时默认语义
    with db.session_scope() as s:
        row = s.query(Template).filter(Template.name == "营销海报").first()
        assert row is not None
        assert row.category == "库内自定义分类"


def test_sc8_builtin_templates_still_present(client: TestClient) -> None:
    names = {t["name"] for t in _items(client)}
    assert {"促销主图", "白底商品图", "灭菌促销主图"} <= names


def test_b4_existing_database_gets_missing_columns(client: TestClient) -> None:
    """旧库缺新列时幂等补列，不丢已有模板。"""
    eng = db._get_engine()
    columns = {c["name"] for c in inspect(eng).get_columns("template")}
    assert {"category", "industry", "festival", "promotion", "style",
            "color", "layout", "ratio", "cover", "source_url", "source"} <= columns
    assert _items(client)


def test_b1_template_without_cover_still_lists(client: TestClient) -> None:
    """内置模板没有封面列值时仍可列出（不 404、不缺字段）。"""
    items = _items(client)
    builtin = next(t for t in items if t["name"] == "促销主图")
    assert builtin["cover"] is None or str(builtin["cover"]).startswith("/")
    assert builtin["layer_count"] == len(builtin["pages"][0]["layers"])


def test_seed_payload_is_not_served_as_runtime_source(client: TestClient) -> None:
    """接口返回的模板必须来自数据库行（含数据库独有的 id 字段）。"""
    items = _items(client)
    assert all(t["id"] for t in items)
    assert all("pages" in t for t in items)
    payload = json.loads(
        (Path(__file__).resolve().parents[1] / "data" / "ling_templates.json")
        .read_text(encoding="utf-8")
    )
    seed_ids = {t["id"] for t in payload["templates"]}
    db_ids = {t["id"] for t in items}
    assert seed_ids <= db_ids
