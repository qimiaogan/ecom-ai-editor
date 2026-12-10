"""详情导出 → 可拖动图层的映射契约（离线，不联网）。"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "import_ling_details", ROOT / "scripts/import_ling_details.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def _detail(layers: list[dict], name: str = "测试模板") -> dict:
    return {"code": "0", "data": {
        "id": "1817908166164226050", "name": name,
        "width": 1125, "height": 2436,
        "layers": layers,
    }}


def _detail_tree(nodes: list[dict]) -> dict:
    """真实 RB136 详情结构：imageTemplateElements[0].tree 是扁平节点数组。"""
    return {"code": "0", "data": {
        "id": "1817908166164226050", "name": "真实模板",
        "imageTemplateElements": [{"key": "root", "title": "设计文件", "tree": nodes}],
    }}


def test_map_detail_parses_real_tree_nodes() -> None:
    """RB136 拿到的真实图层在 tree 里：text 节点带 textStyle，图片节点带 jfs_url。"""
    detail = _detail_tree([
        {"key": 30, "title": "文案1", "type": "text", "visible": True, "opacity": 1,
         "left": 43, "top": 50, "width": 191, "height": 72, "rotate": 0,
         "text": "¥999",
         "textStyle": {"color": "rgb(31, 31, 31)", "fontSize": 36,
                       "fontWeight": "bold", "fontStyle": "normal",
                       "textAlign": "center", "underline": False, "lineThrough": False},
         "z_index": 18},
        {"key": 8, "title": "蒙版5", "type": "mask", "visible": True, "opacity": 1,
         "left": 0, "top": 0, "width": 276, "height": 140,
         "jfs_url": "jfs/t1/70824/16/27844/a.png", "z_index": 14},
        {"key": 1, "title": "分组", "type": "group", "children": [30, 8], "z_index": 0},
    ])
    layers = mod.map_detail_layers(detail)
    assert len(layers) == 2  # group 跳过
    text = next(l for l in layers if l["type"] == "text")
    image = next(l for l in layers if l["type"] == "image")
    assert text["content"] == "¥999"
    assert text["font_size"] == 36
    assert text["font_weight"] == "bold"
    assert text["color"] == "#1f1f1f"  # rgb() 转十六进制
    assert text["align"] == "center"
    assert (text["x"], text["y"]) == (43, 50)
    assert image["src"].endswith("/jfs/t1/70824/16/27844/a.png")
    assert (image["x"], image["y"], image["width"], image["height"]) == (0, 0, 276, 140)
    # z 按 z_index 排序：文字(18) 在图片(14) 之上
    assert text["z"] > image["z"]
    assert all(l["visible"] and not l["locked"] for l in layers)


def test_map_tree_accumulates_group_offset_for_mask_layers() -> None:
    """真实详情：组节点后的子节点 left/top 是组相对坐标，必须累加组偏移。

    黑金模板 ling-1817908166164226050：组2 top=661，蒙版5/6/7 相对 top=0/0/48，
    修正后绝对 y=661/661/709（底部价格区）。文字层的 transform.matrix 是另一套
    坐标系（文案1 matrix.x=138.79 但 left+组偏移=67，按钮实际在 x=48），必须
    统一用 left/top + 组偏移，否则文字跑出按钮被截断。
    """
    detail = _detail_tree([
        {"key": 24, "title": "组 2", "type": "group", "left": 0, "top": 661,
         "width": 800, "height": 140, "children": ["text_1", "mask_1", "mask_2"], "z_index": 0},
        {"key": 20, "title": "文案5", "type": "text", "left": 43, "top": 50,
         "width": 191, "height": 72, "text": "¥999",
         "transform": {"matrix": [1, 0, 0, 1, 140.23, 783.01]},
         "textStyle": {"fontSize": 36}, "z_index": 1},
        {"key": 8, "title": "蒙版5", "type": "mask", "left": 0, "top": 0,
         "width": 276, "height": 140, "jfs_url": "jfs/t1/a.png", "z_index": 2},
        {"key": 9, "title": "蒙版6", "type": "mask", "left": 276, "top": 48,
         "width": 524, "height": 91, "jfs_url": "jfs/t1/b.png", "z_index": 3},
    ])
    layers = mod.map_detail_layers(detail)
    by_name = {l["name"]: l for l in layers}
    text = by_name["文案5"]
    assert (text["x"], text["y"]) == (43, 711)  # left/top + 组偏移，忽略错位的 matrix
    assert (by_name["蒙版5"]["x"], by_name["蒙版5"]["y"]) == (0, 661)
    assert (by_name["蒙版6"]["x"], by_name["蒙版6"]["y"]) == (276, 709)


def test_detail_command_is_self_contained() -> None:
    """详情命令必须多端点探测（任务 136），仍自带下载动作与签名兜底。"""
    cmd = mod.DETAIL_CONSOLE_COMMAND
    assert "ling-details.json" in cmd
    assert "credentials:'include'" in cmd
    assert "RB136" in cmd
    assert "main-image/template" in cmd
    # 签名能力保留：main-image 端点若也需签名时可用
    assert "webpackChunkling_web_platform" in cmd
    assert "[6616]" in cmd
    assert "const md5=str=>" in cmd


def test_map_detail_text_layer_is_editable_and_visible() -> None:
    """详情里的文字必须变成可见、可编辑、可拖动的文字图层。"""
    detail = _detail([{"type": "TEXT", "text": "每满300减50", "x": 60, "y": 80,
                       "fontSize": 48, "color": "#ff0000"}])
    layers = mod.map_detail_layers(detail)
    assert len(layers) == 1
    layer = layers[0]
    assert layer["type"] == "text"
    assert layer["content"] == "每满300减50"
    assert layer["visible"] is True
    assert layer["locked"] is False
    assert layer["x"] == 60 and layer["y"] == 80
    assert layer["font_size"] == 48
    assert layer["color"] == "#ff0000"


def test_map_detail_image_layer_uses_real_asset_url() -> None:
    """详情里的图片资源要作为独立图片层，能单独拖动/替换。"""
    detail = _detail([{"type": "IMAGE", "url": "jfs/t1/a/b.jpg", "x": 10, "y": 20,
                       "width": 200, "height": 300}])
    layers = mod.map_detail_layers(detail)
    assert layers[0]["type"] == "image"
    assert layers[0]["src"].endswith("/jfs/t1/a/b.jpg")
    assert (layers[0]["x"], layers[0]["y"], layers[0]["width"], layers[0]["height"]) == (10, 20, 200, 300)


def test_map_tree_clamps_font_size_to_backend_schema() -> None:
    """后端 LayerIn.font_size 上限 400；真实详情里有 480，必须 clamp 否则保存 422。"""
    detail = _detail_tree([
        {"key": 1, "title": "图层 1", "type": "normal", "visible": True,
         "left": 0, "top": 0, "width": 800, "height": 800,
         "jfs_url": "jfs/t1/a.png", "z_index": 2},
        {"key": 2, "title": "文案", "type": "text", "visible": True,
         "left": 0, "top": 0, "width": 191, "height": 72,
         "text": "标题", "textStyle": {"fontSize": 480, "color": "rgb(0,0,0)"},
         "z_index": 3},
    ])
    layers = mod.map_detail_layers(detail)
    assert all(8 <= l["font_size"] <= 400 for l in layers)
    assert all(l["text_decoration"] in ("none", "underline") for l in layers)


def test_map_detail_reads_probe_endpoint_layer_field() -> None:
    """RB136 探测到主图详情用 imageTemplateElements 字段，必须能映射成图层。"""
    detail = {"code": "0", "data": {"id": "7000", "name": "公开模板",
              "imageTemplateElements": [
                  {"type": "TEXT", "text": "公开文案", "x": 12, "y": 34},
                  {"type": "IMAGE", "url": "jfs/b.jpg", "x": 5, "y": 6},
              ]}}
    layers = mod.map_detail_layers(detail)
    assert [layer["type"] for layer in layers] == ["text", "image"]
    assert layers[0]["content"] == "公开文案"
    assert layers[1]["src"].endswith("/jfs/b.jpg")


def test_map_detail_ignores_unknown_layers_and_keeps_z_order() -> None:
    detail = _detail([
        {"type": "TEXT", "text": "A", "x": 0, "y": 0},
        {"type": "UNKNOWN", "text": "skip"},
        {"type": "TEXT", "text": "B", "x": 5, "y": 5},
    ])
    layers = mod.map_detail_layers(detail)
    assert [layer["content"] for layer in layers] == ["A", "B"]
    assert [layer["z"] for layer in layers] == [0, 1]


def test_map_detail_rejects_expired_or_empty_response() -> None:
    assert mod.map_detail_layers({"code": "STONE_SSO_SESSION_EXPIRED"}) == []
    assert mod.map_detail_layers({"code": "0", "data": None}) == []


def test_build_detail_payload_skips_failed_details(tmp_path: Path) -> None:
    dump = {"details": [
        {"id": "1", "code": "0", "data": {"id": "1", "name": "A", "layers": [
            {"type": "TEXT", "text": "hi", "x": 1, "y": 2}]}},
        {"id": "2", "code": "SIGN_ERROR", "data": None},
    ]}
    payload = mod.build_detail_payload(dump)
    assert len(payload["templates"]) == 1
    assert payload["templates"][0]["name"] == "A"
    assert payload["templates"][0]["layers"][0]["content"] == "hi"


def test_find_detail_dump_in_download_dir(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(mod, "DOWNLOAD_DIR", tmp_path)
    monkeypatch.setattr(mod, "_chrome_download_dirs", lambda: [])
    path = tmp_path / "ling-details.json"
    path.write_text("{}", encoding="utf-8")
    assert mod.find_detail_dump() == path
