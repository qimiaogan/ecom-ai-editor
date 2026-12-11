"""真图层模型：页面 + N 个独立图层元素 + 模板层组 + 合成导出。

与旧 store.layers_json（每次操作结果堆叠）隔离；新数据写 LayerDocument.pages_json。
"""
from __future__ import annotations

import copy
import json
import time
import uuid
from functools import lru_cache
from pathlib import Path

from . import db, store

LAYER_TYPES = {"image", "text", "shape"}
BLENDS = {"normal", "multiply", "screen", "overlay"}
SYSTEM_OWNER = "__system__"
MAX_LAYERS_PER_PAGE = 100


def _models():
    from app import models
    return models


ROLES = ("商品", "图片", "文字", "背景", "LOGO", "参与智能配色")


def infer_role(name: str | None, layer_type: str | None) -> str:
    """图层属性推断：老稿无 role 时按名称/类型补全，供按属性过滤与替换。"""
    n = str(name or "")
    if layer_type == "text" or any(k in n for k in ("文案", "文字", "标题", "说明", "价格")):
        return "文字"
    if any(k in n for k in ("商品", "产品", "主图")):
        return "商品"
    if any(k in n for k in ("背景", "白底", "画面", "底图")):
        return "背景"
    if "LOGO" in n.upper() or any(k in n for k in ("标志", "品牌")):
        return "LOGO"
    if "配色" in n:
        return "参与智能配色"
    return "图片"


def ensure_roles(pages: list[dict]) -> list[dict]:
    """读旧稿时补齐图层属性，不写库、不改 revision。"""
    for page in pages:
        if not isinstance(page, dict):
            continue
        for layer in page.get("layers") or []:
            if isinstance(layer, dict) and layer.get("role") not in ROLES:
                layer["role"] = infer_role(layer.get("name"), layer.get("type"))
    return pages


def new_layer(**kw) -> dict:
    """构造一个完整图层元素，缺失字段给安全默认。"""
    typ = kw.get("type", "image")
    if typ not in LAYER_TYPES:
        raise ValueError("图层类型非法")
    blend = kw.get("blend", "normal")
    if blend not in BLENDS:
        raise ValueError("混合模式非法")
    role = kw.get("role")
    return {
        "id": str(kw.get("id") or uuid.uuid4().hex),
        "type": typ,
        "name": str(kw.get("name") or typ),
        "role": role if role in ROLES else infer_role(str(kw.get("name") or ""), typ),
        "src": kw.get("src"),
        "content": kw.get("content"),
        "x": float(kw.get("x", 0)),
        "y": float(kw.get("y", 0)),
        "width": float(kw.get("width", 200)),
        "height": float(kw.get("height", 200)),
        "rotation": float(kw.get("rotation", 0)),
        "flip_h": bool(kw.get("flip_h", False)),
        "flip_v": bool(kw.get("flip_v", False)),
        "opacity": min(1.0, max(0.0, float(kw.get("opacity", 1.0)))),
        "visible": bool(kw.get("visible", True)),
        "locked": bool(kw.get("locked", False)),
        "z": int(kw.get("z", 0)),
        "blend": blend,
        "font_family": str(kw.get("font_family") or "Arial"),
        "font_size": float(kw.get("font_size", 48)),
        "font_weight": kw.get("font_weight") if kw.get("font_weight") in ("normal", "bold") else "normal",
        "font_style": kw.get("font_style") if kw.get("font_style") in ("normal", "italic") else "normal",
        "text_decoration": kw.get("text_decoration") if kw.get("text_decoration") in ("none", "underline") else "none",
        "color": str(kw.get("color") or "#1d2129"),
        "align": kw.get("align") if kw.get("align") in ("left", "center", "right") else "left",
    }


def default_page(width: int = 1080, height: int = 1080) -> dict:
    return {
        "id": uuid.uuid4().hex,
        "name": "页面 1",
        "width": int(width),
        "height": int(height),
        "background": "#ffffff",
        "layers": [new_layer(id="base", type="image", name="背景", z=0)],
    }


def _migrate_legacy(rows_layers: str | None) -> list[dict]:
    """旧四字段 layers_json → 新页面层组；空/坏数据给默认页。"""
    page = default_page()
    if not rows_layers:
        return [page]
    try:
        old = json.loads(rows_layers)
    except (ValueError, TypeError):
        return [page]
    if not isinstance(old, list):
        return [page]
    # 旧格式首项 id=base，其余为 result_id；转成 image 图层
    layers: list[dict] = []
    for i, item in enumerate(old):
        if not isinstance(item, dict) or not item.get("id"):
            continue
        lid = str(item["id"])
        layers.append(new_layer(
            id=lid, type="image", name="背景" if lid == "base" else lid,
            src=None if lid == "base" else lid, z=i,
            visible=bool(item.get("visible", True)),
            locked=bool(item.get("locked", False)),
            opacity=float(item.get("opacity", 1.0)),
        ))
    if layers:
        page["layers"] = layers
    return [page]


def _doc_row(user: str, image_id: str):
    m = _models()
    with db.session_scope() as s:
        return s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).first()


def get_document(user: str, image_id: str) -> dict:
    """读真图层文档；旧数据自动迁移并落库。"""
    m = _models()
    with db.session_scope() as s:
        row = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).first()
        if row is None:
            pages = [default_page()]
            s.add(m.LayerDocument(
                user=user, image_id=image_id, revision=0, history_seq=0,
                layers_json=json.dumps([], ensure_ascii=False),
                pages_json=json.dumps(pages, ensure_ascii=False),
            ))
            s.flush()
            return {"image_id": image_id, "revision": 0, "history_seq": 0, "pages": pages}
        raw = getattr(row, "pages_json", None)
        if raw:
            try:
                pages = json.loads(raw)
                if isinstance(pages, list) and pages:
                    return {"image_id": image_id, "revision": row.revision,
                            "history_seq": row.history_seq, "pages": ensure_roles(pages)}
            except (ValueError, TypeError):
                pass
        pages = _migrate_legacy(row.layers_json)
        row.pages_json = json.dumps(pages, ensure_ascii=False)
        s.flush()
        return {"image_id": image_id, "revision": row.revision,
                "history_seq": row.history_seq, "pages": ensure_roles(pages)}


def update_document(user: str, image_id: str, pages: list[dict],
                    expected_revision: int | None = None) -> dict:
    """写真图层文档；revision 乐观锁。"""
    if not isinstance(pages, list) or not pages:
        raise ValueError("至少一个页面")
    for p in pages:
        if not isinstance(p, dict) or len(p.get("layers", [])) > MAX_LAYERS_PER_PAGE:
            raise ValueError(f"单页图层数不得超过 {MAX_LAYERS_PER_PAGE}")
    m = _models()
    with db.session_scope() as s:
        row = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).with_for_update().first()
        if row is None:
            raise ValueError("图层文档不存在")
        if expected_revision is not None and expected_revision != row.revision:
            raise ValueError(f"revision 冲突：expected={expected_revision}, current={row.revision}")
        row.pages_json = json.dumps(pages, ensure_ascii=False)
        row.revision += 1
        row.history_seq += 1
        s.flush()
        return {"image_id": image_id, "revision": row.revision,
                "history_seq": row.history_seq, "pages": pages}


def add_layer(user: str, image_id: str, page_id: str | None, layer_kw: dict,
              expected_revision: int | None = None) -> dict:
    """向页面新增一个独立图层元素。"""
    doc = get_document(user, image_id)
    pages = doc["pages"]
    page = next((p for p in pages if p["id"] == page_id), None) or pages[0]
    layer = new_layer(**layer_kw)
    layer["z"] = min(max([lx.get("z", 0) for lx in page["layers"]] + [0]) + 1, 1000)
    page["layers"].append(layer)
    return update_document(user, image_id, pages, expected_revision if expected_revision is not None else doc["revision"])


@lru_cache(maxsize=1)
def _ling_template_seeds() -> list[dict]:
    """读取脚本生成的分层模板种子；文件缺失时保持旧内置模板可用。"""
    path = Path(__file__).resolve().parents[2] / "data" / "ling_templates.json"
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    seeds = payload.get("templates")
    return seeds if isinstance(seeds, list) else []


def _system_templates() -> list[dict]:
    """内置模板：每个都是预置的多图层页面（图片 + 文字）。"""
    def tpl(name: str, layers: list[dict], tid: str | None = None) -> dict:
        page = default_page()
        page["name"] = name
        page["layers"] = [new_layer(**x) for x in layers]
        return {"id": tid or "system-" + uuid.uuid5(uuid.NAMESPACE_DNS, name).hex,
                "name": name, "owner": SYSTEM_OWNER, "pages": [page]}
    builtins = [
        tpl("促销主图", [
            {"id": "base", "type": "image", "name": "背景", "src": None, "z": 0},
            {"type": "text", "name": "主标题", "content": "限时特惠", "x": 60, "y": 80, "width": 500, "height": 70, "z": 1},
            {"type": "text", "name": "副标题", "content": "全场满 199 减 50", "x": 60, "y": 170, "width": 420, "height": 40, "z": 2},
        ]),
        tpl("白底商品图", [
            {"id": "base", "type": "image", "name": "白底", "src": None, "z": 0},
            {"type": "image", "name": "商品位", "src": None, "x": 240, "y": 180, "width": 600, "height": 600, "z": 1},
            {"type": "text", "name": "商品说明", "content": "商品实拍 · 白底展示", "x": 60, "y": 900, "width": 600, "height": 40, "z": 2},
        ]),
        # 拆好图层的示例：4 个真实图片层 + 4 个文字层，层可单独拖入画布自由组合。
        tpl("灭菌促销主图", [
            {"type": "image", "name": "冰蓝场景", "src": "/templates-real/winter-skincare.png",
             "x": 0, "y": 0, "width": 1080, "height": 1080, "z": 0},
            {"type": "image", "name": "产品瓶", "src": "/template-layers/product-bottle.png",
             "x": 620, "y": 210, "width": 380, "height": 589, "z": 1},
            {"type": "image", "name": "蓝色徽章", "src": "/template-layers/blue-badge.png",
             "x": 60, "y": 650, "width": 280, "height": 280, "z": 2},
            {"type": "image", "name": "红色角标", "src": "/template-layers/red-badge.png",
             "x": 840, "y": 80, "width": 180, "height": 100, "z": 3},
            {"type": "text", "name": "主标题", "content": "灭菌率高达 99.9%",
             "x": 50, "y": 60, "width": 620, "height": 90, "z": 4},
            {"type": "text", "name": "卖点", "content": "抗菌 24h",
             "x": 95, "y": 720, "width": 260, "height": 80, "z": 5},
            {"type": "text", "name": "规格", "content": "420ml 家庭装",
             "x": 95, "y": 880, "width": 320, "height": 70, "z": 6},
            {"type": "text", "name": "品牌", "content": "YOUR LOGO",
             "x": 60, "y": 18, "width": 240, "height": 40, "z": 7},
        ]),
    ]
    return builtins


TEMPLATE_META_FIELDS = ("category", "industry", "festival", "promotion", "style",
                        "color", "layout", "ratio", "cover", "source_url", "source")


def seed_templates(overwrite: bool = False) -> int:
    """把导入载荷写入 template 表。

    默认（运行时）：只补库中缺失的元数据，不覆盖已有行的名称/图层 —— 数据库是准。
    overwrite=True（显式导入）：按载荷整体刷新导入模板的名称、图层与元数据。
    """
    seeds = _ling_template_seeds()
    if not seeds:
        return 0
    m = _models()
    with db.session_scope() as s:
        for seed in seeds:
            name = seed.get("name")
            layers = seed.get("layers")
            if not isinstance(name, str) or not name or not isinstance(layers, list) or not layers:
                continue
            tid = str(seed.get("id") or "")
            pages = seed.get("pages") or [{"id": "seed", "name": name,
                                           "width": 1080, "height": 1080,
                                           "background": "#ffffff", "layers": layers}]
            row = s.query(m.Template).filter(m.Template.id == tid).first()
            if row is None:
                s.add(m.Template(
                    id=tid, owner=SYSTEM_OWNER, name=name,
                    pages_json=json.dumps(pages, ensure_ascii=False),
                    created_at=int(seed.get("created_at") or 0),
                    **{f: seed.get(f) for f in TEMPLATE_META_FIELDS},
                ))
                continue
            row.owner = SYSTEM_OWNER
            if overwrite:
                row.name = name
                row.pages_json = json.dumps(pages, ensure_ascii=False)
                for field in TEMPLATE_META_FIELDS:
                    setattr(row, field, seed.get(field))
                continue
            for field in TEMPLATE_META_FIELDS:
                if getattr(row, field, None) in (None, ""):
                    setattr(row, field, seed.get(field))
        if overwrite:
            # 载荷里已不存在的导入模板（id 前缀 ling-）要清掉，避免筛选出现幽灵项。
            keep = {str(seed.get("id") or "") for seed in seeds}
            stale = [row for row in s.query(m.Template)
                     if str(row.id).startswith("ling-") and row.id not in keep]
            for row in stale:
                s.delete(row)
        s.flush()
    return len(seeds)


def _template_cover(row, pages: list[dict]) -> str | None:
    """封面优先用库里的 cover；没有则取首个同源图片层。"""
    if row.cover:
        return row.cover
    for layer in (pages[0].get("layers") if pages else []) or []:
        src = layer.get("src")
        if layer.get("type") == "image" and isinstance(src, str) and src.startswith("/"):
            return src
    return None


def list_templates(user: str) -> list[dict]:
    # 导入载荷缺失的模板先补插进库；库中已有改动不会被载荷覆盖。
    seed_templates()
    m = _models()
    with db.session_scope() as s:
        # 兼容旧数据：只迁移内置模板 ID 对应的旧 owner，避免误改真实用户模板。
        builtins = _system_templates()
        for t in builtins:
            row = s.query(m.Template).filter(m.Template.id == t["id"]).first()
            if row is None:
                # 新增内置模板必须逐条补插，不能依赖“一个都没有”才初始化。
                s.add(m.Template(id=t["id"], owner=SYSTEM_OWNER, name=t["name"],
                                 pages_json=json.dumps(t["pages"], ensure_ascii=False), created_at=0))
                continue
            # 早期内置模板的层组可能落后于代码定义（如白底商品图缺文字层），一并刷新。
            row.owner = SYSTEM_OWNER
            row.pages_json = json.dumps(t["pages"], ensure_ascii=False)
        s.flush()
        rows = s.query(m.Template).filter(
            (m.Template.owner == SYSTEM_OWNER) | (m.Template.owner == user),
        ).order_by(m.Template.created_at.desc()).all()
        items = []
        for r in rows:
            pages = ensure_roles(json.loads(r.pages_json))
            item = {"id": r.id, "name": r.name, "owner": r.owner, "pages": pages,
                    "cover": _template_cover(r, pages),
                    "created_at": r.created_at,
                    "layer_count": len(pages[0].get("layers", [])) if pages else 0}
            for field in TEMPLATE_META_FIELDS:
                if field == "cover":
                    continue
                item[field] = getattr(r, field, None)
            items.append(item)
        return items


def create_template(user: str, name: str, pages: list[dict]) -> dict:
    tid = uuid.uuid4().hex
    m = _models()
    with db.session_scope() as s:
        s.add(m.Template(id=tid, owner=user, name=name,
                         pages_json=json.dumps(pages, ensure_ascii=False), created_at=time.time()))
    return {"id": tid, "name": name, "owner": user, "pages": pages}


def _clone_template_page(source: dict) -> dict:
    page = dict(source)
    page["id"] = uuid.uuid4().hex
    page["layers"] = [
        new_layer(**{**dict(layer), "id": uuid.uuid4().hex, "z": i})
        for i, layer in enumerate(source.get("layers", []))
    ]
    return page


def apply_template(user: str, template_id: str, image_id: str,
                   page_id: str | None = None, expected_revision: int | None = None,
                   mode: str = "replace_page") -> dict:
    """套用模板：深拷贝层组生成全新 id。

    replace_page：写入目标页；add_page：追加模板全部页面；replace_all：用模板全部页面替换当前文档。
    """
    m = _models()
    with db.session_scope() as s:
        tpl = s.query(m.Template).filter(m.Template.id == template_id).first()
        if tpl is None or (tpl.owner != SYSTEM_OWNER and tpl.owner != user):
            raise KeyError("模板不存在或无权使用")
        tpl_pages = ensure_roles(json.loads(tpl.pages_json))
    if not tpl_pages:
        raise ValueError("模板无页面")
    if mode not in ("replace_page", "add_page", "replace_all"):
        raise ValueError("未知套用模式")
    doc = get_document(user, image_id)
    pages = doc["pages"]
    if mode == "replace_all":
        pages = [_clone_template_page(p) for p in tpl_pages]
    elif mode == "add_page":
        pages = [*pages, *[_clone_template_page(p) for p in tpl_pages]]
    else:
        source = tpl_pages[0]
        target = next((p for p in pages if p["id"] == page_id), None) or pages[0]
        target["layers"] = [
            new_layer(**{**dict(layer), "id": uuid.uuid4().hex, "z": i})
            for i, layer in enumerate(source.get("layers", []))
        ]
        target["width"] = source.get("width", target.get("width", 1080))
        target["height"] = source.get("height", target.get("height", 1080))
        target["background"] = source.get("background", target.get("background", "#ffffff"))
    return update_document(user, image_id, pages,
                           expected_revision if expected_revision is not None else doc["revision"])
