"""把浏览器导出的模板详情映射成「可拖动图层」并合并进模板载荷。

背景：/search/template 只给封面（成品海报），不是可编辑模板。
真实图层在 GET /element/template/<id> 的详情里（需 chrome-time/chrome-key 签名），
由 scripts/import_ling_dump.py 的 DETAIL_CONSOLE_COMMAND 在已登录浏览器里导出 ling-details.json。

用法：
    python scripts/import_ling_details.py --dry-run
    python scripts/import_ling_details.py --sync-db
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import crawl_ling_templates as crawler  # noqa: E402

DOWNLOAD_DIR = Path.home() / "Downloads"
PAYLOAD_PATH = ROOT / "backend/data/ling_templates.json"

from import_ling_dump import DETAIL_CONSOLE_COMMAND  # noqa: E402


def _chrome_download_dirs() -> list[Path]:
    import import_ling_dump
    return import_ling_dump._chrome_download_dirs()


def find_detail_dump() -> Path | None:
    candidates: list[Path] = []
    for directory in [DOWNLOAD_DIR, *_chrome_download_dirs()]:
        if not directory.exists():
            continue
        candidates.extend(p for p in directory.glob("ling-details*.json")
                          if p.is_file() and p.stat().st_size > 0)
    return max(candidates, key=lambda p: p.stat().st_mtime) if candidates else None


def _pick(raw: dict, *keys: str, default=None):
    for key in keys:
        value = raw.get(key)
        if value is not None and value != "":
            return value
    return default


def _layer_type(raw: dict) -> str | None:
    text = str(_pick(raw, "type", "elementType", "layerType", default="")).lower()
    if "text" in text:
        return "text"
    if raw.get("jfs_url") or any(k in text for k in ("image", "pic", "img", "mask", "goods", "normal", "background")):
        return "image"
    if "shape" in text:
        return "shape"
    return None


def _abs_url(value) -> str | None:
    if value is None or value == "":
        return None
    text = str(value)
    if text.startswith(("http://", "https://", "/")):
        return text
    return "https://img14.360buyimg.com/imgzone/" + text.lstrip("/")


def _rgb_to_hex(value) -> str:
    """参考站颜色是 rgb(r, g, b)，转成画布图层要用的 #rrggbb。"""
    import re
    text = str(value or "")
    m = re.match(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", text)
    if m:
        return "#" + "".join(f"{min(255, int(v)):02x}" for v in m.groups())
    return text or "#1d2129"


def _detail_trees(data: dict) -> list[list[dict]]:
    """真实 RB136 详情：imageTemplateElements[0].tree 是扁平节点数组。"""
    trees: list[list[dict]] = []
    for element in _pick(data, "imageTemplateElements", "templateElements", default=[]) or []:
        if isinstance(element, dict) and isinstance(element.get("tree"), list):
            trees.append(element["tree"])
        elif isinstance(element, list):
            trees.append(element)
    return trees


def _map_tree_node(raw: dict, z: int, group_offset: tuple[float, float] | None = None) -> dict | None:
    """把 tree 扁平节点映射成画布图层；group 容器返回 None。

    group_offset 是所属组的 (left, top)：真实 RB136 数据里组的子节点 left/top 是
    相对组的局部坐标，必须累加组偏移才是画布绝对坐标（黑金模板蒙版全跑到顶部就是
    因为这个偏移丢了）。有 transform.matrix 的节点 matrix[4]/[5] 已是绝对坐标，
    不得重复累加。
    """
    typ = _layer_type(raw)
    if typ not in ("text", "image"):
        return None
    style = raw.get("textStyle") if isinstance(raw.get("textStyle"), dict) else {}
    # 统一用 left/top + 组偏移。transform.matrix[4]/[5] 是设计稿另一套坐标系
    # （黑金模板文案1 matrix.x=138.79，但 left+组偏移=67 才是按钮内正确位置），
    # 用 matrix 会让文字跑出装饰元素被截断。
    x = float(raw.get("left") or 0)
    y = float(raw.get("top") or 0)
    if group_offset:
        x += group_offset[0]
        y += group_offset[1]
    width = float(raw.get("width") or 200)
    height = float(raw.get("height") or 80)
    return {
        "id": f"real-{raw.get('key', z)}",
        "type": typ,
        "name": str(raw.get("title") or ("文字" if typ == "text" else "图片")),
        "src": _abs_url(_pick(raw, "jfs_url", "url", "src", "imageUrl", "imgUrl")) if typ == "image" else None,
        "content": str(raw.get("text") or "") if typ == "text" else None,
        "x": x, "y": y, "width": width, "height": height,
        "rotation": float(raw.get("rotate") or 0),
        "opacity": float(raw.get("opacity") if raw.get("opacity") is not None else 1),
        "visible": bool(raw.get("visible", True)),
        "locked": False,
        "z": z,
        "blend": str(raw.get("blend_mode") or "normal"),
        "font_family": str(_pick(style, "postScriptName", "fontFamily", default="Arial")),
        # 后端 LayerIn 约束：font_size ∈ [8,400]、decoration ∈ {none,underline}。
        # 真实详情里有 fontSize=480，直接写库会在拖动保存时触发 422。
        "font_size": min(400.0, max(8.0, float(style.get("fontSize") or max(12, height * 0.6)))),
        "font_weight": "bold" if str(style.get("fontWeight", "")).lower() == "bold" else "normal",
        "font_style": "italic" if str(style.get("fontStyle", "")).lower() == "italic" else "normal",
        "text_decoration": "underline" if style.get("underline") else "none",
        "color": _rgb_to_hex(style.get("color")),
        "align": str(style.get("textAlign") or "left"),
    }


def map_detail_layers(detail: dict) -> list[dict]:
    """把详情里的真实元素映射成完整图层（可见、可拖动、可编辑）。

    详情响应结构随参考站版本变化，这里对字段做宽容匹配；未知类型直接跳过，
    失败/过期响应返回空列表，绝不把封面当成「可编辑图层」糊弄过去。
    """
    if not isinstance(detail, dict) or str(detail.get("code", "")) not in ("0", "200"):
        return []
    data = detail.get("data")
    if not isinstance(data, dict):
        return []
    # 真实 RB136 详情：图层在 imageTemplateElements[0].tree（扁平节点），优先解析。
    trees = _detail_trees(data)
    if trees:
        nodes: list[dict] = []
        for tree in trees:
            nodes.extend(n for n in tree if isinstance(n, dict))
        # 不要按 z_index 重排 nodes：tree 顺序承载组→子节点的包含关系，重排会
        # 破坏组偏移上下文（组节点的子节点 left/top 是组相对坐标）。
        # z_index 只用于最后的图层层级赋值。
        mapped: list[dict] = []
        # 真实 RB136 tree：组节点（有 children）后紧跟它的子节点，子节点的
        # left/top 是相对组的局部坐标。维护 pending_group 把组偏移传给后续
        # len(children) 个子节点；有 transform.matrix 的节点自带绝对坐标不受影响。
        pending_group: tuple[tuple[float, float], int] | None = None
        for node in nodes:
            children = node.get("children")
            is_group = bool(children) and str(node.get("type") or "") == "group"
            if pending_group is not None:
                offset, left = pending_group
                layer = _map_tree_node(node, len(mapped), offset)
                pending_group = (offset, left - 1) if left > 1 else None
            else:
                layer = _map_tree_node(node, len(mapped))
            if is_group:
                # 只有组后确实跟着子节点时才建立偏移上下文（兼容旧扁平结构：
                # 旧测试里 group 在末尾、children 是数字 key 且无后续节点）。
                pending_group = (
                    (float(node.get("left") or 0), float(node.get("top") or 0)),
                    len(children),
                )
            if layer is not None:
                # 暂存原始 z_index，映射完成后按它定层级（不能提前 sort nodes，
                # 否则破坏 group→children 的 tree 顺序）。
                layer["_sort_z"] = float(node.get("z_index") if node.get("z_index") is not None else layer["z"])
                mapped.append(layer)
        if mapped:
            mapped.sort(key=lambda l: l["_sort_z"])
            for i, layer in enumerate(mapped):
                layer["z"] = i
                layer.pop("_sort_z", None)
            return mapped
    raw_layers = _pick(data, "layers", "elementList", "elements", "layerList",
                       "imageTemplateElements", "templateElements", default=[])
    if isinstance(raw_layers, dict):
        raw_layers = raw_layers.get("list") or raw_layers.get("items") or []
    if not isinstance(raw_layers, list):
        return []
    # 有些端点把图层包在 {list:[...]} / {elements:[...]} 里
    if len(raw_layers) == 1 and isinstance(raw_layers[0], dict):
        wrapped = _pick(raw_layers[0], "list", "items", "elements", "layers")
        if isinstance(wrapped, list):
            raw_layers = wrapped

    layers: list[dict] = []
    for raw in raw_layers:
        if not isinstance(raw, dict):
            continue
        typ = _layer_type(raw)
        if not typ:
            continue
        x = float(_pick(raw, "x", "left", "positionX", "posX", default=0) or 0)
        y = float(_pick(raw, "y", "top", "positionY", "posY", default=0) or 0)
        width = float(_pick(raw, "width", "w", default=200) or 200)
        height = float(_pick(raw, "height", "h", default=80) or 80)
        layer = {
            "id": str(_pick(raw, "id", "elementId", default="") or f"real-{len(layers)}"),
            "type": typ,
            "name": str(_pick(raw, "name", "title", "label",
                              default="文字" if typ == "text" else "图片")),
            "src": _abs_url(_pick(raw, "url", "src", "imageUrl", "imgUrl",
                                  "fileId", "coverUrl")) if typ == "image" else None,
            "content": str(_pick(raw, "text", "content", "value", "textContent",
                                 default="")) if typ == "text" else None,
            "x": x, "y": y, "width": width, "height": height,
            "rotation": float(_pick(raw, "rotation", "rotate", default=0) or 0),
            "opacity": float(_pick(raw, "opacity", default=1) or 1),
            "visible": bool(_pick(raw, "visible", default=True)),
            "locked": False,
            "z": len(layers),
            "blend": "normal",
            "font_family": str(_pick(raw, "fontFamily", "font_family", default="Arial")),
            "font_size": min(400.0, max(8.0, float(_pick(raw, "fontSize", "font_size",
                                                        default=max(12, height * 0.6))
                                                    or max(12, height * 0.6)))),
            "font_weight": "bold" if str(_pick(raw, "fontWeight", default="")).lower() == "bold" else "normal",
            "font_style": "italic" if str(_pick(raw, "fontStyle", default="")).lower() == "italic" else "normal",
            "text_decoration": "none",
            "color": str(_pick(raw, "color", "fontColor", default="#1d2129")),
            "align": str(_pick(raw, "align", "textAlign", default="left")),
        }
        layers.append(layer)
    return layers


def build_detail_payload(dump: dict) -> dict:
    templates: list[dict] = []
    seen: set[str] = set()
    for detail in dump.get("details") or []:
        layers = map_detail_layers(detail)
        if not layers:
            continue
        data = detail["data"]
        tid = str(data.get("id") or "")
        key = f"ling-{tid}" if not tid.startswith("ling-") else tid
        if key in seen:
            continue
        seen.add(key)
        name = str(data.get("name") or key)
        width = int(_pick(data, "width", "coverWidth", default=1080) or 1080)
        height = int(_pick(data, "height", "coverHeight", default=1080) or 1080)
        cover = _abs_url(_pick(data, "coverUrl", "cover")) or ""
        # 封面作为最底层，真实图层叠在上面；全部可见、可单独拖动。
        base = {"id": "base", "type": "image", "name": "模板画面", "src": cover,
                "x": 0, "y": 0, "width": width, "height": height,
                "z": 0, "visible": True, "locked": False, "opacity": 1.0,
                "rotation": 0, "blend": "normal", "content": None,
                "font_family": "Arial", "font_size": 48, "font_weight": "normal",
                "font_style": "normal", "text_decoration": "none",
                "color": "#1d2129", "align": "left"}
        # 真实图层 z 从 1 开始，把封面（z=0）留在最底层。
        layers = [dict(layer, z=layer["z"] + 1) for layer in layers]
        templates.append({
            "id": key, "name": name, "source": "ling-detail",
            "source_url": crawler.REFERENCE_URL,
            "created_at": int((data.get("publishTime") or 0) / 1000),
            "category": "图片模板", "industry": "综合", "festival": "日常",
            "promotion": "日常", "style": "极简", "color": "米色",
            "layout": "竖版" if height > width else ("横版" if width > height else "方形"),
            "ratio": crawler._ratio_of(width, height),
            "cover": cover,
            "layers": layers,
            "pages": [{"id": "real-page", "name": name, "width": width, "height": height,
                       "background": "#ffffff", "layers": [base, *layers]}],
        })
    return {"templates": templates}


def merge_into_payload(details: dict, payload_path: Path = PAYLOAD_PATH) -> int:
    """用真实图层替换同 id 的占位层模板；无详情的模板原样保留。"""
    try:
        existing = json.loads(payload_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        existing = {"templates": []}
    by_id = {t["id"]: t for t in details["templates"]}
    replaced = 0
    for tpl in existing.get("templates", []):
        new = by_id.pop(tpl.get("id"), None)
        if new is not None:
            # 元数据沿用列表导入结果（真实维度），只替换图层/页面。
            new.update({k: tpl[k] for k in ("category", "industry", "festival", "promotion",
                                           "style", "color", "layout", "ratio", "cover")
                        if tpl.get(k)})
            tpl.clear()
            tpl.update(new)
            replaced += 1
    existing.setdefault("templates", []).extend(by_id.values())
    payload_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                            encoding="utf-8")
    return replaced


def main(argv: list[str] | None = None) -> int:
    import import_ling_dump
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dump", nargs="?", type=Path, default=None,
                        help="ling-details.json 路径（默认取下载目录里最新的）")
    parser.add_argument("--payload", type=Path, default=PAYLOAD_PATH, help="模板载荷路径")
    parser.add_argument("--dry-run", action="store_true", help="只解析统计，不合并")
    parser.add_argument("--sync-db", action="store_true", help="合并后覆盖写库")
    args = parser.parse_args(argv)

    path = args.dump or find_detail_dump()
    if path is None or not path.exists():
        print("没找到 ling-details.json：在已登录的 ling.jd.com 页面 Console 执行"
              " scripts/import_ling_dump.py 的 DETAIL_CONSOLE_COMMAND。", file=sys.stderr)
        return 2
    dump = json.loads(path.read_text(encoding="utf-8"))
    details = dump.get("details") or []
    failed = [d for d in details if str(d.get("code", "")) not in ("0", "200")]
    payload = build_detail_payload(dump)
    print(f"详情 {len(details)} 条，成功解析 {len(payload['templates'])} 条真实图层，失败 {len(failed)} 条")
    if not payload["templates"]:
        return 3
    if args.dry_run:
        return 0
    replaced = merge_into_payload(payload, args.payload)
    print(f"已替换 {replaced} 条占位层模板 → {args.payload}")
    if args.sync_db:
        import os  # noqa: PLC0415
        backend = ROOT / "backend"
        if str(backend) not in sys.path:
            sys.path.insert(0, str(backend))
        # 后端 config 的 env_file=".env" 相对 cwd 解析：必须切到 backend/ 才能读到
        # backend/.env 的 DATABASE_URL（PostgreSQL），否则会误写根目录的 sqlite ecom.db。
        old_cwd = os.getcwd()
        try:
            os.chdir(backend)
            import app.core.config as config  # noqa: PLC0415
            config.get_settings.cache_clear()
            import app.core.db as db  # noqa: PLC0415
            db._engine = None
            db._engine_url = None
            import app.core.true_layers as true_layers  # noqa: PLC0415
            true_layers._ling_template_seeds.cache_clear()
            print(f"已覆盖写库：{true_layers.seed_templates(overwrite=True)} 条")
        finally:
            os.chdir(old_cwd)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
