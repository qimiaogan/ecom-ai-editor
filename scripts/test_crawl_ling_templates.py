"""crawl_ling_templates 的离线契约测试：不联网，只验证解析、映射与错误处理。"""
from __future__ import annotations

import importlib.util
import io
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "crawl_ling_templates", ROOT / "scripts/crawl_ling_templates.py"
)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class _FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
        return False


def _fake_urlopen(payload: dict, calls: list | None = None):
    def _open(req, timeout=None):
        if calls is not None:
            calls.append(req.full_url)
        return _FakeResponse(json.dumps(payload).encode("utf-8"))

    return _open


# ----------------------------------------------------------------- Cookie
def test_load_cookie_reads_netscape_cookies_txt(tmp_path: Path) -> None:
    path = tmp_path / "cookies.txt"
    path.write_text(
        "# Netscape HTTP Cookie File\n"
        ".jd.com\tTRUE\t/\tTRUE\t1780000000\tth\tth-value\n"
        ".jd.com\tTRUE\t/\tTRUE\t1780000000\tpt_key\tpt_value\n",
        encoding="utf-8",
    )
    cookie = mod.load_cookie(path)
    assert "th=th-value" in cookie
    assert "pt_key=pt_value" in cookie


def test_load_cookie_reads_plain_header_text(tmp_path: Path) -> None:
    path = tmp_path / "cookie.txt"
    path.write_text("th=abc; pt_key=def\n", encoding="utf-8")
    cookie = mod.load_cookie(path)
    assert "th=abc" in cookie and "pt_key=def" in cookie


def test_load_cookie_missing_file_raises(tmp_path: Path) -> None:
    with pytest.raises(mod.CrawlError):
        mod.load_cookie(tmp_path / "nope.txt")


# ----------------------------------------------------------------- 接口调用
def test_api_get_raises_session_expired(monkeypatch) -> None:
    monkeypatch.setattr(mod.urllib.request, "urlopen", _fake_urlopen(
        {"code": "STONE_SSO_SESSION_EXPIRED", "data": None, "message": "会话已过期"}))
    with pytest.raises(mod.SessionExpired) as exc:
        mod.api_get("/search/template", "th=abc")
    assert "登录态" in str(exc.value)


def test_api_get_returns_payload(monkeypatch) -> None:
    monkeypatch.setattr(mod.urllib.request, "urlopen",
                        _fake_urlopen({"code": "0", "data": {"list": []}}))
    assert mod.api_get("/search/template", "th=abc")["code"] == "0"


# ----------------------------------------------------------------- 解析与映射
@pytest.mark.parametrize("data", [
    [{"templateId": 1}],
    {"list": [{"templateId": 1}]},
    {"records": [{"templateId": 1}]},
    {"data": {"list": [{"templateId": 1}]}},
    {"data": {"data": {"content": [{"templateId": 1}]}}},
])
def test_extract_list_handles_various_shapes(data) -> None:
    records = mod.extract_list({"code": "0", "data": data})
    assert records == [{"templateId": 1}]


def test_map_template_maps_real_fields() -> None:
    obj = {
        "templateId": "1551479208785940481",
        "templateName": "618大促主图",
        "categoryName": "商品主图",
        "industryName": "食品饮料",
        "festivalName": "618",
        "promotionName": "满减",
        "styleName": "促销",
        "colorName": "红色",
        "ratio": "1:1",
        "coverUrl": "//img.example.com/a.jpg",
        "width": 1080, "height": 1080,
    }
    tpl = mod.map_template(obj, 0)
    assert tpl is not None
    assert tpl["id"] == "ling-1551479208785940481"
    assert tpl["name"] == "618大促主图"
    assert tpl["festival"] == "618"
    assert tpl["category"] == "商品主图"
    assert tpl["layout"] == "方形"
    assert tpl["cover"] == "//img.example.com/a.jpg"
    assert tpl["pages"][0]["layers"][0]["src"] == "//img.example.com/a.jpg"
    assert tpl["source"] == "ling-crawl"


def test_map_template_reads_festival_from_tags() -> None:
    obj = {
        "id": 7,
        "title": "双11狂欢海报",
        "cover": "https://img.example.com/b.jpg",
        "tags": [{"tagType": "festival", "tagName": "双11"}],
    }
    tpl = mod.map_template(obj, 0)
    assert tpl is not None
    assert tpl["festival"] == "双11"


def test_map_template_skips_records_without_name_or_cover() -> None:
    assert mod.map_template({"cover": "https://x/a.jpg"}, 0) is None
    assert mod.map_template({"templateName": "x"}, 0) is None


def test_parse_tags_groups_by_dimension() -> None:
    payload = {"code": "0", "data": [
        {"tagType": "festival", "tagName": "618"},
        {"tagType": "festival", "tagName": "双11"},
        {"tagType": "category", "tagName": "商品主图"},
    ]}
    vocabulary = mod.parse_tags(payload)
    assert vocabulary["festival"] == ["618", "双11"]
    assert vocabulary["category"] == ["商品主图"]


# ----------------------------------------------------------------- 抓取主流程
def test_crawl_builds_importable_payload(monkeypatch) -> None:
    page = {
        "code": "0",
        "data": {"list": [{
            "templateId": "1", "templateName": "618大促主图",
            "coverUrl": "https://img.example.com/a.jpg", "festivalName": "618",
        }], "total": 1},
    }

    def fake_api_get(path, cookie, params=None, timeout=20.0):
        if path == "/search/tag":
            return {"code": "0", "data": [{"tagType": "festival", "tagName": "618"}]}
        return page

    monkeypatch.setattr(mod, "api_get", fake_api_get)
    payload = mod.crawl("th=abc", max_pages=1, page_size=50, delay=0)
    assert len(payload["templates"]) == 1
    assert payload["source"] == "ling-crawl"
    assert payload["vocabulary"]["festival"] == ["618"]
    tpl = payload["templates"][0]
    assert {"id", "name", "pages", "layers", "category", "industry", "festival",
            "promotion", "style", "color", "layout", "ratio", "cover", "source_url"} <= set(tpl)


def test_crawl_stops_when_page_is_short(monkeypatch) -> None:
    calls: list[str] = []

    def fake_api_get(path, cookie, params=None, timeout=20.0):
        calls.append(path)
        return {"code": "0", "data": {"list": [
            {"templateId": "1", "templateName": "A", "cover": "https://x/a.jpg"},
        ]}}

    monkeypatch.setattr(mod, "api_get", fake_api_get)
    payload = mod.crawl("th=abc", max_pages=5, page_size=50, delay=0)
    assert len(payload["templates"]) == 1
    assert calls.count("/search/template") == 1  # 不足一页即停


# ----------------------------------------------------------------- CLI
def test_main_reports_missing_cookie_file(tmp_path: Path, capsys) -> None:
    assert mod.main(["--cookie-file", str(tmp_path / "nope.txt")]) == 2
    assert "Cookie" in capsys.readouterr().err


def test_main_reports_session_expired(tmp_path: Path, monkeypatch, capsys) -> None:
    cookie_file = tmp_path / "cookie.txt"
    cookie_file.write_text("th=abc", encoding="utf-8")

    def boom(*args, **kwargs):
        raise mod.SessionExpired("STONE_SSO_SESSION_EXPIRED：登录态无效")

    monkeypatch.setattr(mod, "crawl", boom)
    assert mod.main(["--cookie-file", str(cookie_file)]) == 3
    assert "登录态" in capsys.readouterr().err


def test_main_writes_payload_and_syncs(monkeypatch, tmp_path: Path) -> None:
    cookie_file = tmp_path / "cookie.txt"
    cookie_file.write_text("th=abc", encoding="utf-8")
    out = tmp_path / "crawled.json"
    synced: list[bool] = []

    monkeypatch.setattr(mod, "crawl", lambda *a, **k: {
        "source": "ling-crawl", "source_url": mod.REFERENCE_URL, "generated_at": "now",
        "vocabulary": {}, "templates": [{
            "id": "ling-1", "name": "模板1", "layers": [{"id": "base", "type": "image",
                                                         "name": "背景场景", "src": "x"}],
            "pages": [{"id": "p", "name": "模板1", "width": 1080, "height": 1080,
                       "background": "#fff", "layers": []}],
            "cover": "https://x/a.jpg",
        }],
    })
    monkeypatch.setattr(mod, "download_images", lambda templates, image_dir: None)
    monkeypatch.setattr(mod, "sync_database", lambda: synced.append(True) or 1)

    assert mod.main(["--cookie-file", str(cookie_file), "--out", str(out), "--sync-db"]) == 0
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert payload["templates"][0]["name"] == "模板1"
    assert synced == [True]


# ----------------------------------------------------------------- 真实标签树
def test_parse_tag_tree_maps_tag_ids_to_names_and_groups() -> None:
    payload = {"code": "0", "data": [
        {"id": "g1", "name": "电商节日", "top": False, "childrenList": [
            {"id": "t1", "name": "618"}]},
    ]}
    tags = mod.parse_tag_tree(payload)
    assert tags["t1"]["name"] == "618"
    assert tags["t1"]["group"] == "电商节日"


def test_dimension_rules_match_real_reference_group_names() -> None:
    """参考站真实分组名是「电商节庆 / 创意用途」，旧规则只认「节日 / 创意形式」会漏映射。"""
    assert mod.dimension_for_group("模板分类", "商品主图") == "category"
    assert mod.dimension_for_group("使用行业", "数码电器") == "industry"
    assert mod.dimension_for_group("电商节庆", "七夕") == "festival"
    assert mod.dimension_for_group("创意用途", "低价促销") == "style"


def test_parse_tag_tree_accepts_flat_tag_list() -> None:
    payload = {"code": "0", "data": [
        {"id": "t1", "name": "618", "tagType": "电商节日"},
    ]}
    tags = mod.parse_tag_tree(payload)
    assert tags["t1"]["name"] == "618"


def test_ratio_of_normalizes_raw_pixel_sizes() -> None:
    """真实封面原始像素比必须收敛到常见比例，否则前端「尺寸」筛选会被几十种像素比撑爆。"""
    assert mod._ratio_of(800, 800) == "1:1"
    assert mod._ratio_of(1920, 900) == "2:1"
    assert mod._ratio_of(1280, 960) == "4:3"
    assert mod._ratio_of(1125, 2436) == "9:16"
    assert mod._ratio_of(460, 1380) == "9:16"
    assert mod._ratio_of(1280, 6948) == "9:16"
    assert mod._ratio_of(1280, 10707) == "9:16"


def test_map_real_template_uses_real_tag_dimensions() -> None:
    tags = {
        "t-poster": {"name": "营销海报", "group": "模板分类"},
        "t-digital": {"name": "数码电器", "group": "使用行业"},
        "t-618": {"name": "618", "group": "电商节日"},
    }
    obj = {"id": "1", "name": "黑金", "coverUrl": "jfs/a.jpg", "coverWidth": 800,
           "coverHeight": 800, "tagList": ["t-poster", "t-digital", "t-618"]}
    tpl = mod.map_real_template(obj, 0, tags=tags)
    assert tpl is not None
    assert tpl["category"] == "营销海报"
    assert tpl["industry"] == "数码电器"
    assert tpl["festival"] == "618"
    assert tpl["tag_ids"] == ["t-poster", "t-digital", "t-618"]


def test_map_real_template_keeps_contract_three_layers() -> None:
    """契约 C2：系统模板 ≥3 层且含 image+text（抓取模板不能只有 1 层背景）。"""
    obj = {"id": "1", "name": "黑金", "coverUrl": "jfs/a.jpg",
           "coverWidth": 800, "coverHeight": 800}
    tpl = mod.map_real_template(obj, 0)
    layers = tpl["layers"]
    assert len(layers) >= 3
    assert {layer["type"] for layer in layers} >= {"image", "text"}


def test_map_real_template_placeholders_are_hidden() -> None:
    """占位层默认隐藏：画布上不得出现灰块/文字遮挡参考站的成品封面。"""
    obj = {"id": "1", "name": "黑金", "coverUrl": "jfs/a.jpg",
           "coverWidth": 800, "coverHeight": 800}
    layers = mod.map_real_template(obj, 0)["layers"]
    assert layers[0]["visible"] is True
    assert all(layer["visible"] is False for layer in layers[1:])

