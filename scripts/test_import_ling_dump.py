"""import_ling_dump 的离线契约测试：不联网，验证浏览器导出数据 → 载荷 → 导入的映射。"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "import_ling_dump", ROOT / "scripts/import_ling_dump.py"
)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def _dump(count: int = 2) -> dict:
    pages = [{"code": "0", "data": {"list": [
        {
            "templateId": str(1000 + i),
            "templateName": f"真实模板{i}",
            "coverUrl": f"https://img.example.com/{i}.jpg",
            "categoryName": "营销海报",
            "industryName": "食品饮料",
            "festivalName": "618" if i == 0 else "日常",
            "ratio": "1:1",
        } for i in range(count)], "total": count}}]
    tags = {"code": "0", "data": [{"tagType": "festival", "tagName": "618"}]}
    return {"pages": pages, "tags": tags}


def test_build_payload_maps_browser_dump_to_templates() -> None:
    payload = mod.build_payload(_dump(2))
    assert len(payload["templates"]) == 2
    tpl = payload["templates"][0]
    assert tpl["id"] == "ling-1000"
    assert tpl["name"] == "真实模板0"
    assert tpl["festival"] == "618"
    assert tpl["category"] == "营销海报"
    assert tpl["source"] == "ling-crawl"
    assert tpl["pages"][0]["layers"]
    assert payload["vocabulary"]["festival"] == ["618"]


def test_build_payload_deduplicates_ids() -> None:
    dump = _dump(2)
    dump["pages"][0]["data"]["list"].append(dump["pages"][0]["data"]["list"][0])
    payload = mod.build_payload(dump)
    assert len(payload["templates"]) == 2


def test_build_payload_accepts_single_response_body() -> None:
    payload = mod.build_payload({"code": "0", "data": {"list": [
        {"templateId": "7", "templateName": "A", "cover": "https://x/a.jpg"}]}})
    assert len(payload["templates"]) == 1


def test_find_latest_dump_picks_newest(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    old = tmp_path / "ling-templates.json"
    new = tmp_path / "ling-templates-2.json"
    old.write_text("{}", encoding="utf-8")
    new.write_text("{}", encoding="utf-8")
    import os
    os.utime(old, (1, 1))
    os.utime(new, (2, 2))
    assert mod.find_latest_dump() == new


def test_main_dry_run_reports_parsed_templates(tmp_path: Path, monkeypatch,
                                               capsys) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    dump = tmp_path / "ling-templates.json"
    dump.write_text(json.dumps(_dump(2), ensure_ascii=False), encoding="utf-8")
    assert mod.main(["--dry-run"]) == 0
    assert "2" in capsys.readouterr().out


def test_main_without_dump_file_returns_2(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    assert mod.main([]) == 2


def test_main_with_expired_session_returns_3(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    dump = tmp_path / "ling-templates.json"
    dump.write_text(json.dumps({"pages": [{"code": "STONE_SSO_SESSION_EXPIRED", "data": None}],
                                "tags": {}}), encoding="utf-8")
    assert mod.main(["--dry-run"]) == 3


def test_console_command_is_self_contained() -> None:
    """浏览器侧命令必须自带 fetch + 下载动作，不依赖外部上下文。"""
    cmd = mod.CONSOLE_COMMAND
    assert "l-api.jd.com/search/template" in cmd
    assert "credentials:'include'" in cmd
    assert "ling-templates.json" in cmd


# ----------------------------------------------------------------- 真实导出结构
REAL_TAG_TREE = {
    "code": "0",
    "data": [
        {"id": "g1", "name": "电商节日", "top": False, "childrenList": [
            {"id": "t-618", "name": "618"}, {"id": "t-daily", "name": "日常"}]},
        {"id": "g2", "name": "使用行业", "top": False, "childrenList": [
            {"id": "t-digital", "name": "数码电器"}]},
        {"id": "g3", "name": "模板分类", "top": False, "childrenList": [
            {"id": "t-poster", "name": "营销海报"}]},
    ],
}

REAL_TEMPLATE = {
    "id": "1817908166164226050",
    "name": "黑金",
    "type": "IMAGE",
    "tagList": ["t-poster", "t-digital", "t-618"],
    "coverUrl": "jfs/t1/239501/9/12927/83863/66a7660fFcd4b88d6/37038203689d7581.jpg",
    "coverWidth": 800,
    "coverHeight": 800,
    "layout": "UNKNOWN",
    "publishTime": 1700000000000,
}


def _real_dump(count: int = 1, tag_tree: dict | None = None) -> dict:
    return {
        "hit": "zoneCode=LING_IMAGE",
        "pages": [{"p": 1, "n": count}],
        "tag": tag_tree if tag_tree is not None else REAL_TAG_TREE,
        "templates": [dict(REAL_TEMPLATE, id=str(1817908166164226050 + i),
                           name=f"真实海报{i}") for i in range(count)],
    }


def test_build_payload_reads_templates_array_and_real_tag_dimensions() -> None:
    """真实导出结构：templates 数组 + tag 标签树 → 维度用参考站的真实取值。"""
    payload = mod.build_payload(_real_dump(2))
    assert len(payload["templates"]) == 2
    tpl = payload["templates"][0]
    assert tpl["category"] == "营销海报"
    assert tpl["industry"] == "数码电器"
    assert tpl["festival"] == "618"
    assert tpl["source"] == "ling-crawl"


def test_build_payload_falls_back_to_name_when_tag_missing() -> None:
    """没有标签树时仍能按名称推断维度，不至于全是默认值。"""
    payload = mod.build_payload(_real_dump(1, tag_tree={"code": "0", "data": []}))
    tpl = payload["templates"][0]
    assert tpl["category"]
    assert tpl["festival"]


def test_collect_records_accepts_real_templates_array() -> None:
    records = mod.collect_records(_real_dump(3))
    assert len(records) == 3
    assert records[0]["name"].startswith("真实海报")


def test_find_all_dumps_merges_every_export(tmp_path: Path, monkeypatch) -> None:
    """多次浏览器导出应当合并，而不是只取最新一个。"""
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    (tmp_path / "ling-templates.json").write_text(
        json.dumps(_real_dump(1), ensure_ascii=False), encoding="utf-8")
    (tmp_path / "ling-templates (1).json").write_text(
        json.dumps(_real_dump(2), ensure_ascii=False), encoding="utf-8")
    dumps = mod.find_all_dumps()
    assert len(dumps) == 2
    merged = mod.merge_dumps(dumps)
    # 两个导出文件里的模板 id 相同，去重后应为 2 条
    assert len(merged["templates"]) == 2


def test_main_limit_caps_imported_templates(tmp_path: Path, monkeypatch, capsys) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    (tmp_path / "ling-templates.json").write_text(
        json.dumps(_real_dump(5), ensure_ascii=False), encoding="utf-8")
    out = tmp_path / "payload.json"
    assert mod.main(["--out", str(out), "--limit", "2", "--no-images"]) == 0
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert len(payload["templates"]) == 2


def test_console_command_fixes_pagination_and_reads_tag_tree() -> None:
    """命令必须修正 data 是数组的分页 bug，并抓真实标签树。"""
    cmd = mod.CONSOLE_COMMAND
    assert "Array.isArray" in cmd
    assert "search/tag?zoneCode=" in cmd
    assert "parentCode=template" in cmd
    assert "for(let p=1;p<=40;p++)" in cmd


def test_console_command_signs_details_with_page_hash_or_inline_md5() -> None:
    """详情签名必须优先复用页面自身 hash 工厂（自带 MD5 实测被服务端拒签），且仍自带 MD5 兜底。

    任务 135：用户回传 100 个详情全部 LING_AUTHORIZATION_AUTHENTICATION_FAILED，
    浏览器实测确认已加载 chunk 里模块 6616 工厂函数仍可取出——照抄参考站签名才可解。
    """
    cmd = mod.CONSOLE_COMMAND
    # 优先复用页面自身 hash 工厂（模块 6616）
    assert "webpackChunkling_web_platform" in cmd
    assert "[6616]" in cmd
    assert "mod.exports.hash" in cmd
    # probe 自检：hash('abc') 必须是标准 MD5 前缀，否则不信任页面 hash
    assert "90015098" in cmd
    # 自带 MD5 保留兜底，绝不退化成「无签名」
    assert "const md5=str=>" in cmd
    assert "hashSrc" in cmd and "uid=" in cmd
    assert "'chrome-key':key" in cmd
    assert "'chrome-time':String(ts)" in cmd


def test_detail_console_command_reuses_page_hash() -> None:
    """只抓详情的命令同样必须先取页面 hash（用户实际跑的就是这条）。"""
    cmd = mod.DETAIL_CONSOLE_COMMAND
    assert "webpackChunkling_web_platform" in cmd
    assert "mod.exports.hash" in cmd
    assert "const md5=str=>" in cmd
    assert "hashSrc" in cmd
    assert "ling-details.json" in cmd


def test_console_commands_read_uid_from_page_global_user() -> None:
    """签名 uid 必须与参考站 la(e) 一致：优先 window.__user，/tenant/user/info 兜底。"""
    assert "window.__user" in mod.CONSOLE_COMMAND
    assert "tenant/user/info" in mod.CONSOLE_COMMAND


def test_detail_command_probes_all_candidate_endpoints() -> None:
    """任务 136：/element/template/<id> 是编辑自己模板的接口，对公开模板必然无权限。

    必须探测全部候选详情端点、输出诊断、自动选可用端点——而非死磕签名。
    """
    cmd = mod.DETAIL_CONSOLE_COMMAND
    # 版本标记：用户回传日志能自证跑的是哪一版命令
    assert "RB136" in cmd
    # 无签名的公开主图详情端点（关键正确接口）
    assert "/element/main-image/template/" in cmd
    assert "/element/main-image/template/by-ids" in cmd
    # 保留签名端点作为候选之一（对照用）
    assert "/element/template/" in cmd
    # 探测诊断：每个端点的 code / data keys / 图层字段与层数
    assert "probe" in cmd
    assert "layerField" in cmd
    assert "nLayers" in cmd
    # 自动选路 + 仍下载文件
    assert "chosen" in cmd
    assert "ling-details.json" in cmd
    # 下载失败兜底：数据缓存到 window，提供用户手势触发的手动下载
    assert "window.__RB_DETAILS__" in cmd
    assert "appendChild(a)" in cmd


def test_manual_download_command_uses_cached_payload() -> None:
    """自动下载被 Chrome 拦时，用户手动敲回车从 window 缓存导出同一份数据。"""
    cmd = mod.MANUAL_DOWNLOAD_COMMAND
    assert "window.__RB_DETAILS_JSON__" in cmd
    assert "ling-details.json" in cmd
    assert "a.click()" in cmd


