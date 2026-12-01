"""背景素材库路由（bg-asset-library）。

- POST   /api/assets/background       上传背景素材（@s1；格式 @b3 / 大小 @b4 校验）
- GET    /api/assets/background       列举本人素材（@s2；owner 隔离）
- GET    /api/assets/background/{id}  访问素材图（@b2 越权统一 404）
- DELETE /api/assets/background/{id}  删除本人素材（@s6；@b7 他人 404）
"""
from __future__ import annotations

import io
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.store import (
    asset_owner,
    delete_asset,
    get_asset_image,
    list_assets,
    owner_allowed,
    put_asset,
)

router = APIRouter(prefix="/api/assets", tags=["assets"])

_ALLOWED = {"image/png", "image/jpeg", "image/webp"}
_CTYPE_EXT = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}


@router.post("/background")
async def upload_background(file: UploadFile = File(...), user: str = Depends(get_current_user)):
    data = await file.read()
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "空文件")
    # @b3 格式非法：非 PNG/JPG/WEBP → 400
    ctype = file.content_type or ""
    if ctype not in _ALLOWED:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "仅支持 PNG/JPG/WEBP 格式")
    # @b4 超限：>10MB → 413
    if len(data) > get_settings().max_asset_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "素材超过 10MB 上限")
    asset_id = uuid.uuid4().hex
    put_asset(asset_id, data, user, meta={"filename": file.filename, "content_type": ctype})
    img = get_asset_image(asset_id)
    return {
        "asset_id": asset_id,
        "width": img.width,
        "height": img.height,
        "url": f"/api/assets/background/{asset_id}",
    }


@router.get("/background")
def list_background(user: str = Depends(get_current_user)):
    items = list_assets(user)
    return {"assets": [{**it, "url": f"/api/assets/background/{it['asset_id']}"} for it in items]}


@router.get("/background/{asset_id}")
def get_background(asset_id: str, user: str = Depends(get_current_user)):
    # @b2 越权：与存在与否统一返回 404，避免泄露素材是否存在（IDOR 防护）
    if not owner_allowed(asset_owner(asset_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    img = get_asset_image(asset_id)
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@router.delete("/background/{asset_id}")
def delete_background(asset_id: str, user: str = Depends(get_current_user)):
    ok = delete_asset(asset_id, user)
    if not ok:
        # @b7 删除他人 / 不存在：统一 404
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    return {"deleted": asset_id}
