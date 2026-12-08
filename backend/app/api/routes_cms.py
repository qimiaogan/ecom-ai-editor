"""素材后台：公开读 + 管理 CRUD + 字段级 diff 审计 + 软删。

契约：docs/specs/cms-admin/contract.md（权限/公开读/写操作/MinIO）。
"""
from __future__ import annotations

import json
import time
import uuid
from typing import Any, Callable

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core import db
from app.core.security import get_current_admin

router = APIRouter(prefix="/api", tags=["cms"])

_STATUSES = {"draft", "published", "archived"}


# ---- Pydantic（只声明白名单字段，内部字段不可写）----

class CampaignIn(BaseModel):
    title: str = Field(min_length=1, max_length=64)
    subtitle: str = Field(default="", max_length=128)
    cover_asset_id: str = Field(min_length=1, max_length=64)
    category: str = Field(default="活动运营", max_length=32)
    start_at: float
    end_at: float
    sort_order: int = Field(default=0, ge=-1000, le=10000)

    @field_validator("title", "subtitle", "cover_asset_id", "category")
    @classmethod
    def _no_html(cls, v: str) -> str:
        if "<" in v or ">" in v:
            raise ValueError("不得包含尖括号")
        return v


class CampaignPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=64)
    subtitle: str | None = Field(default=None, max_length=128)
    cover_asset_id: str | None = Field(default=None, min_length=1, max_length=64)
    category: str | None = Field(default=None, max_length=32)
    start_at: float | None = None
    end_at: float | None = None
    sort_order: int | None = Field(default=None, ge=-1000, le=10000)


class MaterialIn(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    category: str = Field(min_length=1, max_length=32)
    prompt: str = Field(min_length=1, max_length=2000)
    ratio: str = Field(default="1:1", max_length=16)
    tag: str = Field(default="", max_length=32)
    cover_asset_id: str = Field(min_length=1, max_length=64)
    thumb_asset_id: str = Field(min_length=1, max_length=64)
    sort_order: int = Field(default=0, ge=-1000, le=10000)


class MaterialPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=128)
    category: str | None = Field(default=None, min_length=1, max_length=32)
    prompt: str | None = Field(default=None, min_length=1, max_length=2000)
    ratio: str | None = Field(default=None, max_length=16)
    tag: str | None = Field(default=None, max_length=32)
    cover_asset_id: str | None = Field(default=None, min_length=1, max_length=64)
    thumb_asset_id: str | None = Field(default=None, min_length=1, max_length=64)
    sort_order: int | None = Field(default=None, ge=-1000, le=10000)


# ---- helpers ----

def _write_audit(s, actor: str, action: str, target_type: str, target_id: str, diff: dict) -> None:
    from app.models import AdminAudit

    s.add(AdminAudit(
        actor=actor, action=action, target_type=target_type,
        target_id=target_id, detail=json.dumps(diff, ensure_ascii=False), ts=time.time(),
    ))


def _to_dict(row) -> dict[str, Any]:
    return {c.name: getattr(row, c.name) for c in row.__table__.columns
            if c.name not in {"created_by"}}


def _field_diff(old: dict, new: dict) -> dict:
    """只记变化的字段；值不回显 Key/token（本域无敏感字段，仍做防御）。"""
    diff: dict[str, Any] = {}
    for k, v in new.items():
        if k not in old or old[k] == v:
            continue
        diff[k] = {"from": old[k], "to": v}
    return diff


def _create_diff(data: dict) -> dict:
    """新建审计也用统一 diff 格式：from=null。"""
    return {k: {"from": None, "to": v} for k, v in data.items()}


def _get_or_404(s, model, item_id: str):
    row = s.query(model).filter(model.id == item_id).first()
    if not row or row.status == "archived":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "记录不存在")
    return row


def _apply_patch(row, patch: dict) -> None:
    for k, v in patch.items():
        if hasattr(row, k):
            setattr(row, k, v)


# ---- 公开读 ----

@router.get("/campaigns/active")
def active_campaigns() -> dict:
    from app.models import Campaign

    now = time.time()
    with db.session_scope() as s:
        rows = (s.query(Campaign)
                .filter(Campaign.status == "published",
                        Campaign.start_at <= now, Campaign.end_at >= now)
                .order_by(Campaign.sort_order.asc())
                .all())
        return {"items": [_to_dict(r) for r in rows]}


@router.get("/materials")
def published_materials(category: str | None = None) -> dict:
    from app.models import Material

    with db.session_scope() as s:
        q = s.query(Material).filter(Material.status == "published")
        if category:
            q = q.filter(Material.category == category)
        rows = q.order_by(Material.sort_order.asc()).all()
        return {"items": [_to_dict(r) for r in rows]}


# ---- 管理：campaigns ----

@router.get("/admin/campaigns")
def admin_campaigns(actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    with db.session_scope() as s:
        rows = s.query(Campaign).order_by(Campaign.sort_order.asc()).all()
        return {"items": [_to_dict(r) for r in rows]}


@router.post("/admin/campaigns")
def create_campaign(body: CampaignIn, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    if body.start_at >= body.end_at:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "开始时间必须早于结束时间")
    item_id = str(uuid.uuid4())
    now = time.time()
    with db.session_scope() as s:
        s.add(Campaign(id=item_id, **body.model_dump(), status="draft",
                       created_by=actor, created_at=now, updated_at=now))
        _write_audit(s, actor, "create", "campaign", item_id, _create_diff(body.model_dump()))
    return {"id": item_id}


@router.put("/admin/campaigns/{item_id}")
def update_campaign(item_id: str, body: CampaignPatch, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    patch = body.model_dump(exclude_none=True)
    with db.session_scope() as s:
        row = _get_or_404(s, Campaign, item_id)
        diff = _field_diff(_to_dict(row), patch)
        if not diff:
            return {"id": item_id, "changed": False}
        _apply_patch(row, patch)
        row.updated_at = time.time()
        _write_audit(s, actor, "update", "campaign", item_id, diff)
    return {"id": item_id, "changed": True}


@router.post("/admin/campaigns/{item_id}/publish")
def publish_campaign(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    return _set_status(Campaign, item_id, "published", actor)


@router.post("/admin/campaigns/{item_id}/archive")
def archive_campaign(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    return _set_status(Campaign, item_id, "archived", actor)


@router.delete("/admin/campaigns/{item_id}")
def delete_campaign(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Campaign

    return _set_status(Campaign, item_id, "archived", actor, action="delete")


# ---- 管理：materials ----

@router.get("/admin/materials")
def admin_materials(actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    with db.session_scope() as s:
        rows = s.query(Material).order_by(Material.sort_order.asc()).all()
        return {"items": [_to_dict(r) for r in rows]}


@router.post("/admin/materials")
def create_material(body: MaterialIn, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    item_id = str(uuid.uuid4())
    now = time.time()
    with db.session_scope() as s:
        s.add(Material(id=item_id, **body.model_dump(), status="draft",
                       created_by=actor, created_at=now, updated_at=now))
        _write_audit(s, actor, "create", "material", item_id, _create_diff(body.model_dump()))
    return {"id": item_id}


@router.put("/admin/materials/{item_id}")
def update_material(item_id: str, body: MaterialPatch, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    patch = body.model_dump(exclude_none=True)
    with db.session_scope() as s:
        row = _get_or_404(s, Material, item_id)
        diff = _field_diff(_to_dict(row), patch)
        if not diff:
            return {"id": item_id, "changed": False}
        _apply_patch(row, patch)
        row.updated_at = time.time()
        _write_audit(s, actor, "update", "material", item_id, diff)
    return {"id": item_id, "changed": True}


@router.post("/admin/materials/{item_id}/publish")
def publish_material(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    return _set_status(Material, item_id, "published", actor)


@router.post("/admin/materials/{item_id}/archive")
def archive_material(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    return _set_status(Material, item_id, "archived", actor)


@router.delete("/admin/materials/{item_id}")
def delete_material(item_id: str, actor: str = Depends(get_current_admin)) -> dict:
    from app.models import Material

    return _set_status(Material, item_id, "archived", actor, action="delete")


def _set_status(model, item_id: str, new_status: str, actor: str, action: str = "status") -> dict:
    if new_status not in _STATUSES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "非法状态")
    with db.session_scope() as s:
        row = _get_or_404(s, model, item_id)
        old = row.status
        row.status = new_status
        row.updated_at = time.time()
        _write_audit(s, actor, action, model.__tablename__.rstrip("s"), item_id,
                     {"status": {"from": old, "to": new_status}})
    return {"id": item_id, "status": new_status}


# ---- 审计 ----

@router.get("/admin/audit")
def admin_audit(actor: str = Depends(get_current_admin)) -> dict:
    from app.models import AdminAudit

    with db.session_scope() as s:
        rows = (s.query(AdminAudit).order_by(AdminAudit.ts.desc()).limit(200).all())
        return {"items": [{
            "id": r.id, "actor": r.actor, "action": r.action,
            "target_type": r.target_type, "target_id": r.target_id,
            "detail": json.loads(r.detail), "ts": r.ts,
        } for r in rows]}


# ---- 素材上传（MinIO）----

_ALLOWED_IMAGE_TYPES = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}
_MAX_ASSET_BYTES = 10 * 1024 * 1024


@router.post("/admin/assets")
def upload_cms_asset(file: UploadFile = File(...), actor: str = Depends(get_current_admin)) -> dict:
    """管理员上传素材图：严格 MIME 白名单 + 魔数校验 + 流式上限 + 审计。"""
    from io import BytesIO

    from PIL import Image, UnidentifiedImageError

    from app.core.config import get_settings

    settings = get_settings()
    # 流式读取：先读上限+1 字节，超限立即拒绝，不把超大 body 全量缓冲进内存
    data = file.file.read(_MAX_ASSET_BYTES + 1)
    if len(data) > _MAX_ASSET_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "文件超过 10MB")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "空文件")
    claimed = (file.content_type or "").split(";")[0].lower()
    if claimed not in _ALLOWED_IMAGE_TYPES:
        # 显式拒绝 SVG（同源存储型 XSS）：image/svg+xml 不在白名单
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "仅支持 PNG/JPEG/WebP，禁止 SVG")
    try:
        with Image.open(BytesIO(data)) as im:
            im.verify()  # 魔数 + 结构校验，不信上传头
            detected = im.format
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "图片内容无法识别") from None
    if detected != _ALLOWED_IMAGE_TYPES[claimed]:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "声明类型与图片内容不符")

    asset_id = f"cms-{uuid.uuid4().hex}"
    try:
        from app.core.db import get_minio
        get_minio().put_object(settings.minio_bucket, asset_id, BytesIO(data),
                               len(data), content_type=claimed)
    except Exception:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "素材存储暂不可用") from None
    with db.session_scope() as s:
        _write_audit(s, actor, "upload", "asset", asset_id,
                     {"content_type": {"from": None, "to": claimed},
                      "size": {"from": None, "to": len(data)}})
    return {"asset_id": asset_id}


@router.get("/cms/assets/{asset_id}")
def read_cms_asset(asset_id: str) -> Response:
    """公开读营销素材图；只允许被 published 活动/素材引用且未归档的 asset。"""
    import re

    from app.core.config import get_settings
    from app.core.db import get_minio
    from app.models import Campaign, Material

    settings = get_settings()
    if not re.fullmatch(r"cms-[0-9a-f]{32}", asset_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "非法素材 id")
    # 软删/归档检查：只放行仍被 published 记录引用的素材
    now = time.time()
    with db.session_scope() as s:
        in_campaign = (s.query(Campaign.id).filter(
            Campaign.status == "published", Campaign.start_at <= now, Campaign.end_at >= now,
            ((Campaign.cover_asset_id == asset_id))
        ).first() is not None)
        in_material = (s.query(Material.id).filter(
            Material.status == "published",
            ((Material.cover_asset_id == asset_id) | (Material.thumb_asset_id == asset_id))
        ).first() is not None)
    if not in_campaign and not in_material:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "素材不存在或已下架")
    try:
        obj = get_minio().get_object(settings.minio_bucket, asset_id)
        data = obj.read()
        content_type = (obj.headers.get("Content-Type") or "image/png").split(";")[0]
        if content_type not in _ALLOWED_IMAGE_TYPES:
            raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "非图片素材")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "素材不存在") from None
    return Response(content=data, media_type=content_type,
                    headers={"Cache-Control": "private, max-age=300",
                             "X-Content-Type-Options": "nosniff"})
