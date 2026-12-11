"""真图层 API：页面/图层元素/模板层组/合成导出。owner 隔离 + revision 锁。"""
from __future__ import annotations

import io
import re
import urllib.request
import uuid
from typing import Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, Field, model_validator
from PIL import Image, ImageOps

from app.api.deps import get_current_user
from app.core import store, true_layers
from app.core.config import get_settings
from app.edits import segment, text_font
from app.edits import mask as mask_ops

router = APIRouter(tags=["true-layers"])

# 任务 143：真实模板图层 src 是京东 CDN 远程 URL（img14.360buyimg.com 等）。
# 安全：严格白名单域名 + 仅 https + 重定向也校验 + 超时 + 大小上限，杜绝 SSRF/文件读取。
_REMOTE_IMAGE_HOST = re.compile(r"^img\d+\.360buyimg\.com$")
_MAX_REMOTE_BYTES = 12 * 1024 * 1024


def _is_allowed_remote_url(url: str) -> bool:
    try:
        p = urlparse(url)
        return p.scheme == "https" and bool(_REMOTE_IMAGE_HOST.fullmatch(p.hostname or ""))
    except Exception:
        return False


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001
        if not _is_allowed_remote_url(str(newurl)):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "远程图片重定向目标非法")
        return super().redirect_request(req, fp, code, msg, headers, newurl)  # type: ignore[arg-type]


def _fetch_remote_image(url: str) -> bytes:
    if not _is_allowed_remote_url(url):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "远程图片地址非法")
    opener = urllib.request.build_opener(_SafeRedirect())
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; RetouchBench/1.0)"})
    try:
        with opener.open(req, timeout=8) as resp:
            length = resp.headers.get("Content-Length")
            if length and int(length) > _MAX_REMOTE_BYTES:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "远程图片过大")
            data = resp.read(_MAX_REMOTE_BYTES + 1)
            if len(data) > _MAX_REMOTE_BYTES:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "远程图片过大")
            return data
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"远程图片下载失败：{type(exc).__name__}") from exc


class LayerIn(BaseModel):
    id: str | None = Field(None, max_length=64)
    type: Literal["image", "text", "shape"] = "image"
    name: str = Field("图层", max_length=128)
    role: Literal["商品", "图片", "文字", "背景", "LOGO", "参与智能配色"] | None = None
    src: str | None = Field(None, max_length=128)
    content: str | None = Field(None, max_length=4000)
    x: float = Field(0, ge=-100000, le=100000)
    y: float = Field(0, ge=-100000, le=100000)
    width: float = Field(200, ge=1, le=4096)
    height: float = Field(200, ge=1, le=4096)
    rotation: float = Field(0, ge=-360, le=360)
    flip_h: bool = False
    flip_v: bool = False
    opacity: float = Field(1.0, ge=0, le=1)
    visible: bool = True
    locked: bool = False
    z: int = Field(0, ge=0, le=1000)
    blend: Literal["normal", "multiply", "screen", "overlay"] = "normal"
    font_family: str = Field("Arial", max_length=64, pattern=r"^[\w\u4e00-\u9fa5 \-]+$")
    font_size: float = Field(48, ge=8, le=400)
    font_weight: Literal["normal", "bold"] = "normal"
    font_style: Literal["normal", "italic"] = "normal"
    text_decoration: Literal["none", "underline"] = "none"
    color: str = Field("#1d2129", pattern="^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")
    align: Literal["left", "center", "right"] = "left"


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
    mode: str = Field("replace_page", pattern="^(replace_page|add_page|replace_all)$")


class CompositeIn(BaseModel):
    image_id: str
    page_id: str | None = None
    format: str = Field("PNG", pattern="^(PNG|JPEG|WEBP)$")


class PreviewIn(BaseModel):
    image_id: str
    page_id: str | None = None


class StrokeIn(BaseModel):
    x: float = Field(ge=-100000, le=100000)
    y: float = Field(ge=-100000, le=100000)
    r: int = Field(1, ge=1, le=256)
    label: Literal[0, 1]

    @model_validator(mode="before")
    @classmethod
    def _from_tuple(cls, v):
        if isinstance(v, (list, tuple)) and len(v) == 4:
            return {"x": v[0], "y": v[1], "r": v[2], "label": v[3]}
        return v


class MattingIn(BaseModel):
    image_id: str = Field(min_length=1, max_length=64)
    page_id: str | None = None
    strokes: list[StrokeIn] = Field(default_factory=list, max_length=200)
    feather: int = Field(2, ge=0, le=16)
    revision: int | None = None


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
    # 套用模板只做图层深拷贝+DB 写入，无 AI 算力消耗，不占免费额度。
    # 配额仅用于 matting/composite/run_tool 等真实计算端点。
    try:
        return true_layers.apply_template(user, template_id, body.image_id, body.page_id, body.revision, body.mode)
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


@router.post("/api/layers/matting")
def matting(body: MattingIn, user: str = Depends(get_current_user)):
    """笔画智能抠图：前景/背景笔画作为 GrabCut 种子，拆出主体层 + 背景层写回当前页。"""
    _guard(user, body.image_id)
    doc = true_layers.get_document(user, body.image_id)
    pages = doc["pages"]
    page = next((p for p in pages if p["id"] == body.page_id), None) or pages[0]
    expected = body.revision if body.revision is not None else doc["revision"]
    # 校验前置：revision 冲突先于配额与任何昂贵计算，失败不留孤儿、不吞配额。
    if expected != doc["revision"]:
        raise HTTPException(status.HTTP_409_CONFLICT, "文档已变更，请刷新后重试")
    # 配额前置：GrabCut/u2net 是重计算，必须先在算力消耗前挡住滥用（A04）。
    if not store.consume_quota(user, 1):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额不足")
    try:
        # 原图来自上传的 image_id（owner 由 _guard 校验），而非 base 层 src（默认 None）。
        data = store.get_bytes(body.image_id)
        if data is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "原图不存在")
        try:
            src_img = Image.open(io.BytesIO(data)).convert("RGBA")
        except Exception:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "原图不是有效图片")
        # 笔画坐标来自画布（页面坐标系），先映射到原图像素，再随 2048 降采样同比缩放。
        ow, oh = src_img.size
        pw, ph = int(page.get("width", 1080)), int(page.get("height", 1080))
        sx, sy = (ow / pw if pw else 1.0), (oh / ph if ph else 1.0)
        ds = min(1.0, 2048 / max(ow, oh))  # 超大图降采样到 2048 边长，防算力放大
        k = min(sx, sy) * ds
        strokes = [(int(s.x * sx * ds), int(s.y * sy * ds),
                    max(1, int(s.r * k)), s.label) for s in body.strokes]
        if ds < 1.0:
            src_img = src_img.resize((max(1, int(ow * ds)), max(1, int(oh * ds))),
                                     Image.Resampling.LANCZOS)
        alpha = segment.scribble_mask(src_img.convert("RGB"), strokes)
        if body.feather:
            alpha = mask_ops.feather(alpha, body.feather)
        # 主体层：原图像素 + 抠图 alpha，序列化到内存（尚未落库）。
        subject = src_img.copy()
        subject.putalpha(alpha)
        buf = io.BytesIO()
        subject.save(buf, format="PNG")
    except HTTPException:
        store.refund_quota(user, 1)
        raise
    except Exception:
        store.refund_quota(user, 1)
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "抠图处理失败")
    subject_key = f"res:{uuid.uuid4().hex}"
    store.put_bytes(subject_key, buf.getvalue(), owner=user)
    max_z = max([l.get("z", 0) for l in page["layers"]] + [0])
    page["layers"] = [
        {**l, "visible": False} if l.get("id") == "base" else l
        for l in page["layers"]
    ]
    page["layers"].append(true_layers.new_layer(
        type="image", name="背景 · 原图", src=body.image_id,
        width=page.get("width", src_img.width), height=page.get("height", src_img.height), z=max_z + 1,
    ))
    page["layers"].append(true_layers.new_layer(
        type="image", name="主体 · 智能抠图", src=subject_key,
        width=page.get("width", src_img.width), height=page.get("height", src_img.height), z=max_z + 2,
    ))
    try:
        return true_layers.update_document(user, body.image_id, pages, expected)
    except ValueError as e:
        # 并发抢锁失败：删孤儿对象 + 退配额，请求未产出不得计费。
        store.delete_object(subject_key, user)
        store.refund_quota(user, 1)
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


def _hex_color(value: object, default: tuple[int, int, int, int] = (29, 36, 41, 255)) -> tuple[int, int, int, int]:
    """解析 #RRGGBB / #RRGGBBAA 为 RGBA；非法值回退默认深色。"""
    if not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?", value):
        return default
    r, g, b = int(value[1:3], 16), int(value[3:5], 16), int(value[5:7], 16)
    a = int(value[7:9], 16) if len(value) == 9 else 255
    return (r, g, b, a)


def _render_page_bytes(user: str, page: dict, fmt: str = "PNG") -> bytes:
    """把一页图层合成为图片字节；预览与导出共用，避免两套渲染逻辑漂移。"""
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

        # 文字层：真字体 + 样式画到透明 tile，统一走 blend/opacity 合成路径。
        if layer.get("type") == "text":
            tw = max(1, min(4096, int(float(layer.get("width", 200)))))
            th = max(1, min(4096, int(float(layer.get("height", 48)))))
            content = str(layer.get("content") or "")
            font = text_font.resolve_font(
                str(layer.get("font_family") or "Arial"),
                str(layer.get("font_weight") or "normal"),
                int(float(layer.get("font_size", 48))),
            )
            fill = _hex_color(layer.get("color"))
            align = str(layer.get("align") or "left")
            underline = layer.get("text_decoration") == "underline"
            tile = text_font.render_text_tile(content, tw, th, font, fill, align, underline)
            # tile 可能按字体行高扩展过：上移半个差值，让字形中心仍对齐设计稿的图层中心。
            paste_y = y - (tile.height - th) // 2
            if layer.get("flip_h"):
                tile = ImageOps.mirror(tile)
            if layer.get("flip_v"):
                tile = ImageOps.flip(tile)
            rot = float(layer.get("rotation", 0))
            if rot:
                tile = tile.rotate(rot, expand=True, resample=Image.Resampling.BICUBIC)
            _paste_blended(canvas, tile, x, paste_y, opacity, blend)
            continue

        if not src:
            # 无内容图层（占位）跳过，不污染画布。
            continue
        # A01：本地 key 每个候选单独鉴权；只从「确实属于本人」的 key 读取。
        # 远程图片只走白名单 CDN（任务 143），不允许任意 URL（SSRF）。
        candidates = []
        remote_data: bytes | None = None
        if src.startswith(("res:", "bg-asset:")):
            candidates = [src]
        elif re.fullmatch(r"[A-Za-z0-9_-]{1,64}", str(src)):  # 裸 id：上传原图/友好素材 id/旧文档
            candidates = [f"bg-asset:{src}", src, f"res:{src}"]
        elif str(src).startswith("https://"):
            if not _is_allowed_remote_url(src):
                raise HTTPException(status.HTTP_404_NOT_FOUND, "图层素材标识非法")
            remote_data = _fetch_remote_image(src)
        if not candidates and remote_data is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "图层素材标识非法")
        if remote_data is not None:
            data = remote_data
        else:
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
        if layer.get("flip_h"):
            im = ImageOps.mirror(im)
        if layer.get("flip_v"):
            im = ImageOps.flip(im)
        rotation = float(layer.get("rotation", 0))
        if rotation:
            im = im.rotate(rotation, expand=True, resample=Image.Resampling.BICUBIC)
        _paste_blended(canvas, im, x, y, opacity, blend)
    buf = io.BytesIO()
    out = canvas.convert("RGB") if fmt != "PNG" else canvas
    out.save(buf, fmt)
    return buf.getvalue()


@router.post("/api/layers/composite")
def composite(body: CompositeIn, user: str = Depends(get_current_user)):
    """按 z 顺序合成页面所有可见图层，返回新 result_id（正式导出，计配额）。"""
    _guard(user, body.image_id)
    if not store.consume_quota(user, 1):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额不足")
    doc = true_layers.get_document(user, body.image_id)
    page = next((p for p in doc["pages"] if p["id"] == body.page_id), None) or doc["pages"][0]
    data = _render_page_bytes(user, page, body.format.upper())
    rid = uuid.uuid4().hex
    store.put_bytes(f"res:{rid}", data, owner=user)
    return {"result_id": rid, "url": f"/api/results/{rid}"}


@router.post("/api/layers/preview")
def preview(body: PreviewIn, user: str = Depends(get_current_user)):
    """整图模式的可视预览：合成当前页直接回 PNG，不落库、不扣配额。"""
    _guard(user, body.image_id)
    doc = true_layers.get_document(user, body.image_id)
    page = next((p for p in doc["pages"] if p["id"] == body.page_id), None) or doc["pages"][0]
    return Response(
        content=_render_page_bytes(user, page, "PNG"),
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )
