"""真图层 API：页面/图层元素/模板层组/合成导出。owner 隔离 + revision 锁。"""
from __future__ import annotations

import io
import re
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from PIL import Image, ImageDraw

from app.api.deps import get_current_user
from app.core import store, true_layers
from app.core.config import get_settings

router = APIRouter(tags=["true-layers"])


class LayerIn(BaseModel):
    id: str | None = Field(None, max_length=64)
    type: Literal["image", "text", "shape"] = "image"
    name: str = Field("图层", max_length=128)
    src: str | None = Field(None, max_length=128)
    content: str | None = Field(None, max_length=4000)
    x: float = Field(0, ge=-100000, le=100000)
    y: float = Field(0, ge=-100000, le=100000)
    width: float = Field(200, ge=1, le=4096)
    height: float = Field(200, ge=1, le=4096)
    rotation: float = Field(0, ge=-360, le=360)
    opacity: float = Field(1.0, ge=0, le=1)
    visible: bool = True
    locked: bool = False
    z: int = Field(0, ge=0, le=1000)
    blend: Literal["normal", "multiply", "screen", "overlay"] = "normal"


class PageIn(BaseModel):
    id: str | None = None
    name: str = "页面"
    width: int = Field(1080, ge=64, le=4096)
    height: int = Field(1080, ge=64, le=4096)
    background: str = Field("#ffffff", pattern="^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")
    layers: list[LayerIn] = Field(default_factory=list, max_length=100)


class DocumentIn(BaseModel):
    image_id: str = Field(min_length=1, max_length=64)
    pages: list[PageIn] = Field(min_length=1, max_length=50)
    revision: int | None = None


class AddLayerIn(BaseModel):
    image_id: str
    page_id: str | None = None
    layer: LayerIn
    revision: int | None = None


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    pages: list[PageIn] = Field(min_length=1, max_length=50)


class ApplyIn(BaseModel):
    image_id: str
    page_id: str | None = None
    revision: int | None = None


class CompositeIn(BaseModel):
    image_id: str
    page_id: str | None = None
    format: str = Field("PNG", pattern="^(PNG|JPEG|WEBP)$")


def _guard(user: str, image_id: str) -> None:
    try:
        store.assert_image_owner(user, image_id)
    except KeyError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "图片不存在或无权访问")


@router.get("/api/layers/document")
def get_document(image_id: str, user: str = Depends(get_current_user)):
    _guard(user, image_id)
    return true_layers.get_document(user, image_id)


def _pages_dict(pages: list[PageIn]) -> list[dict]:
    out = []
    for p in pages:
        d = p.model_dump()
        d["layers"] = [true_layers.new_layer(**{**l, "id": l.get("id") or None}) for l in d["layers"]]
        out.append(d)
    return out


@router.put("/api/layers/document")
def put_document(body: DocumentIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    try:
        return true_layers.update_document(user, body.image_id, _pages_dict(body.pages), body.revision)
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


@router.post("/api/layers/add")
def add_layer(body: AddLayerIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    try:
        return true_layers.add_layer(user, body.image_id, body.page_id,
                                     body.layer.model_dump(), body.revision)
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


@router.get("/api/templates")
def list_templates(user: str = Depends(get_current_user)):
    return {"items": true_layers.list_templates(user)}


@router.post("/api/templates")
def create_template(body: TemplateIn, user: str = Depends(get_current_user)):
    return true_layers.create_template(user, body.name, _pages_dict(body.pages))


@router.post("/api/templates/{template_id}/apply")
def apply_template(template_id: str, body: ApplyIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    if not store.consume_quota(user, 1):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额不足")
    try:
        return true_layers.apply_template(user, template_id, body.image_id, body.page_id, body.revision)
    except KeyError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


def _paste_blended(canvas: Image.Image, tile: Image.Image, x: int, y: int,
                   opacity: float, blend: str) -> None:
    """把透明 tile 按 opacity/blend 合成到画布：先按 alpha 混合像素，再贴回。"""
    from PIL import ImageChops
    if opacity < 1:
        tile = tile.copy()
        tile.putalpha(Image.eval(tile.getchannel("A"), lambda a: int(a * opacity)))
    region = canvas.crop((x, y, x + tile.width, y + tile.height))
    if blend == "normal":
        merged = Image.alpha_composite(region, tile)
    else:
        # 在 tile 的 alpha 范围内做混合，透明区域保持底图不变。
        if blend == "multiply":
            effect = ImageChops.multiply(region, tile)
        elif blend == "screen":
            effect = ImageChops.screen(region, tile)
        else:
            effect = ImageChops.overlay(region, tile)
        mask = tile.getchannel("A")
        merged = Image.composite(effect, region, mask)
    canvas.paste(merged, (x, y))


@router.post("/api/layers/composite")
def composite(body: CompositeIn, user: str = Depends(get_current_user)):
    """按 z 顺序合成页面所有可见图层，返回新 result_id。"""
    _guard(user, body.image_id)
    if not store.consume_quota(user, 1):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额不足")
    doc = true_layers.get_document(user, body.image_id)
    page = next((p for p in doc["pages"] if p["id"] == body.page_id), None) or doc["pages"][0]
    w, h = int(page.get("width", 1080)), int(page.get("height", 1080))
    if not (64 <= w <= 4096 and 64 <= h <= 4096):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "页面尺寸超出范围")
    bg = page.get("background", "#ffffff")
    if not isinstance(bg, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?", bg):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "背景色非法")
    canvas = Image.new("RGBA", (w, h), bg)
    for layer in sorted(page.get("layers", []), key=lambda x: x.get("z", 0)):
        if not layer.get("visible", True):
            continue
        opacity = max(0, min(1, float(layer.get("opacity", 1))))
        x, y = int(layer.get("x", 0)), int(layer.get("y", 0))
        blend = layer.get("blend", "normal")
        src = layer.get("src")

        # 文字层：先画到透明 tile，统一走 blend/opacity 合成路径。
        if layer.get("type") == "text":
            tw = max(1, min(4096, int(float(layer.get("width", 200)))))
            th = max(1, min(4096, int(float(layer.get("height", 48)))))
            tile = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
            ImageDraw.Draw(tile).text((0, 0), str(layer.get("content") or ""), fill=(0, 0, 0, 255))
            rot = float(layer.get("rotation", 0))
            if rot:
                tile = tile.rotate(rot, expand=True, resample=Image.Resampling.BICUBIC)
            _paste_blended(canvas, tile, x, y, opacity, blend)
            continue

        if not src:
            # 无内容图层（占位）跳过，不污染画布。
            continue
        # A01：每个候选 key 单独鉴权；只从「确实属于本人」的 key 读取。
        candidates = []
        if src.startswith(("res:", "bg-asset:")):
            candidates = [src]
        elif re.fullmatch(r"[0-9a-f]{32}", src):  # 旧文档裸 id 兼容
            candidates = [f"res:{src}", f"bg-asset:{src}"]
        if not candidates:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "图层素材标识非法")
        allowed = [k for k in candidates if store.get_bytes(k) is not None
                   and store.owner_allowed(store.owner_of(k), user)]
        if not allowed:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "图层素材不存在或无权访问")
        data = store.get_bytes(allowed[0])
        try:
            im = Image.open(io.BytesIO(data)).convert("RGBA")
        except Exception:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "图层素材不是有效图片")
        iw, ih = int(layer.get("width", im.width)), int(layer.get("height", im.height))
        if not (1 <= iw <= 4096 and 1 <= ih <= 4096):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "图层尺寸超出范围")
        im = im.resize((max(1, iw), max(1, ih)), Image.Resampling.LANCZOS)
        rotation = float(layer.get("rotation", 0))
        if rotation:
            im = im.rotate(rotation, expand=True, resample=Image.Resampling.BICUBIC)
        _paste_blended(canvas, im, x, y, opacity, blend)
    rid = uuid.uuid4().hex
    buf = io.BytesIO()
    fmt = body.format.upper()
    out = canvas.convert("RGB") if fmt != "PNG" else canvas
    out.save(buf, fmt)
    store.put_bytes(f"res:{rid}", buf.getvalue(), owner=user)
    return {"result_id": rid, "url": f"/api/results/{rid}"}
