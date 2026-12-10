"""generate_ling_templates 的离线契约测试：不联网，仅验证生成数据结构。"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "generate_ling_templates", ROOT / "scripts/generate_ling_templates.py"
)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def _keywords() -> list[dict]:
    return [
        {"name": "广告banner", "link": "https://ling.jd.com/zones/LING_IMAGE/image?top=1001"},
        {"name": "营销海报", "link": "https://ling.jd.com/zones/LING_IMAGE/image?top=1002"},
    ]


def test_build_templates_from_public_keywords_has_layered_data() -> None:
    payload = mod.build_templates(_keywords())

    assert payload["source"] == "ling-image-public-config+reference-screenshot"
    templates = payload["templates"]
    assert len(templates) >= 20
    assert len({t["id"] for t in templates}) == len(templates)
    assert all(t["id"].startswith("ling-") for t in templates)

    ad = next(t for t in templates if t["name"] == "广告banner")
    assert ad["source_url"].endswith("top=1001")
    assert ad["category"] == "广告banner"
    assert ad["pages"][0]["layers"] == ad["layers"]
    assert ad["pages"][0]["width"] == 1080
    layers = ad["layers"]
    assert len(layers) >= 5
    images = [layer for layer in layers if layer["type"] == "image" and layer.get("src")]
    texts = [layer for layer in layers if layer["type"] == "text" and layer.get("content")]
    assert len(images) >= 2 and len(texts) >= 3
    assert all(str(layer["src"]).startswith("/") for layer in images)
    for layer in texts:
        assert {"font_family", "font_size", "color", "align"} <= set(layer)


def test_decorative_images_never_cover_price_text() -> None:
    """回归锁：装饰图片层不得压住左下角价格文字（真机曾出现叠字）。"""
    payload = mod.build_templates(_keywords())
    price_box = (60, 700, 560, 820)
    for tpl in payload["templates"]:
        for layer in tpl["layers"]:
            if layer["type"] != "image" or layer["width"] >= 1080:
                continue  # 背景场景图铺满画布，不参与遮挡判定
            x1, y1 = layer["x"], layer["y"]
            x2, y2 = x1 + layer["width"], y1 + layer["height"]
            overlaps = x1 < price_box[2] and x2 > price_box[0] and y1 < price_box[3] and y2 > price_box[1]
            assert not overlaps, f"{tpl['name']} 的装饰图 {layer['name']} 压住价格文字"


def test_every_festival_has_templates_whose_copy_contains_the_festival() -> None:
    """用户要求：选 618 就该看到 618 的模板，双11 就是带双11 的模板。"""
    payload = mod.build_templates(_keywords())
    templates = payload["templates"]
    festivals = payload["vocabulary"]["festival"]

    for festival in festivals:
        hits = [t for t in templates if t["festival"] == festival]
        assert len(hits) >= 2, f"节日 {festival} 只有 {len(hits)} 条模板"
        for tpl in hits:
            copy_text = " ".join(
                str(layer.get("content", "")) for layer in tpl["layers"] if layer["type"] == "text"
            )
            assert festival in copy_text or festival in tpl["name"], (
                f"{tpl['name']} 标了节日 {festival}，但文案/名称里没有出现该节日词"
            )


def test_main_festivals_are_covered() -> None:
    payload = mod.build_templates(_keywords())
    festivals = set(payload["vocabulary"]["festival"])
    for must in ("618", "双11", "年货节", "元旦节", "女神节", "中秋节", "国庆节"):
        assert must in festivals, f"缺少节日 {must}"


def test_every_filter_vocabulary_value_has_at_least_one_template() -> None:
    """参考站的每个筛选取值都要有模板，避免筛出来是空的。"""
    payload = mod.build_templates(_keywords())
    templates = payload["templates"]
    vocabulary = payload["vocabulary"]
    for dimension in ("category", "industry", "festival", "promotion", "style", "color", "layout"):
        values = vocabulary[dimension]
        covered = {t[dimension] for t in templates}
        missing = [v for v in values if v not in covered]
        assert not missing, f"{dimension} 维度无模板覆盖：{missing}"


def test_festival_covers_are_generated_and_decorated(tmp_path: Path, monkeypatch) -> None:
    """列表页封面必须带节日字样（不是原始场景图），且画布背景仍是干净场景图。"""
    monkeypatch.setenv("RB_TEMPLATE_COVER_DIR", str(tmp_path))
    payload = mod.build_templates(_keywords(), with_covers=True)
    festivals = set(payload["vocabulary"]["festival"])

    festival_tpls = [t for t in payload["templates"] if t["festival"] in festivals]
    assert festival_tpls, "没有节日模板"
    for tpl in festival_tpls:
        assert tpl["cover"].startswith("/templates-festival/"), tpl["name"]
        cover_file = tmp_path / Path(tpl["cover"]).name
        assert cover_file.exists(), f"{tpl['name']} 封面文件缺失"
        assert cover_file.stat().st_size > 1000, f"{tpl['name']} 封面文件过小"
        background_src = tpl["layers"][0]["src"]
        assert background_src.startswith("/templates-real/"), "画布背景应为原始场景图"
        assert tpl["cover"] != background_src, "封面与画布背景不能是同一张图"


def test_cover_images_have_expected_size(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("RB_TEMPLATE_COVER_DIR", str(tmp_path))
    payload = mod.build_templates(_keywords(), with_covers=True)
    from PIL import Image

    tpl = next(t for t in payload["templates"] if t["cover"].startswith("/templates-festival/"))
    with Image.open(tmp_path / Path(tpl["cover"]).name) as img:
        assert img.size == (mod.COVER_SIZE, mod.COVER_SIZE)


def test_festival_artwork_does_not_show_another_festival() -> None:
    """回归锁：带「年货节」文案的底图只能给年货节模板用（否则 618 模板里写着年货节）。"""
    payload = mod.build_templates(_keywords())
    for tpl in payload["templates"]:
        artwork = json.dumps([tpl["cover"], tpl["layers"]], ensure_ascii=False)
        if "year-end-clearance" in artwork:
            assert tpl["festival"] == "年货节", f"{tpl['name']} 误用了年货节底图"


def test_fallback_keywords_keep_public_config_items() -> None:
    names = {item["name"] for item in mod.FALLBACK_HOT_KEYWORDS}
    assert {"广告banner", "营销海报", "战报", "直播背景"} <= names


def test_main_offline_writes_and_checks_json(tmp_path: Path, capsys, monkeypatch) -> None:
    monkeypatch.setenv("RB_TEMPLATE_COVER_DIR", str(tmp_path / "covers"))
    out = tmp_path / "ling_templates.json"

    assert mod.main(["--offline", "--out", str(out)]) == 0
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert len(payload["templates"]) >= 20
    assert mod.main(["--offline", "--out", str(out), "--check"]) == 0

    out.write_text("{}", encoding="utf-8")
    assert mod.main(["--offline", "--out", str(out), "--check"]) != 0
    assert "不一致" in capsys.readouterr().err


def test_help_exits_zero(capsys) -> None:
    with pytest.raises(SystemExit) as exc:
        mod.main(["--help"])
    assert exc.value.code == 0
    out = capsys.readouterr().out
    assert "--offline" in out
    assert "--sync-db" in out


def test_sync_database_imports_payload_into_db(monkeypatch, tmp_path) -> None:
    """--sync-db 走导入语义：把生成结果覆盖写进数据库模板表。"""
    calls: list[bool] = []

    class _FakeTemplates:
        @staticmethod
        def seed_templates(overwrite: bool = False) -> int:
            calls.append(overwrite)
            return 24

    class _FakeDb:
        @staticmethod
        def init_db() -> None:
            calls.append(False)

    import sys
    import types
    app_pkg = types.ModuleType("app")
    core_pkg = types.ModuleType("app.core")
    db_mod = types.ModuleType("app.core.db")
    db_mod.init_db = _FakeDb.init_db
    tl_mod = types.ModuleType("app.core.true_layers")
    tl_mod.seed_templates = _FakeTemplates.seed_templates
    core_pkg.db = db_mod
    core_pkg.true_layers = tl_mod
    app_pkg.core = core_pkg
    monkeypatch.setitem(sys.modules, "app", app_pkg)
    monkeypatch.setitem(sys.modules, "app.core", core_pkg)
    monkeypatch.setitem(sys.modules, "app.core.db", db_mod)
    monkeypatch.setitem(sys.modules, "app.core.true_layers", tl_mod)

    assert mod.main(["--offline", "--sync-db"]) == 0
    assert calls[-1] is True
