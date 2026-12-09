"""图片上传路由（含 MIME/体积/像素边界，防解压炸弹与 A04 滥用）。"""
from __future__ import annotations

import io
import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.store import get_bytes, owner_allowed, owner_of, put_bytes

router = APIRouter(prefix="/api/images", tags=["images"])
_ALLOWED = {"image/png", "image/jpeg", "image/webp"}
_KEY_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


@router.post("/upload")
async def upload(file: UploadFile = File(...), user: str = Depends(get_current_user)):
    data = await file.read()
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "空文件")
    settings = get_settings()
    if (file.content_type or "") not in _ALLOWED:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "仅支持 PNG/JPG/WEBP 格式")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "图片超过上传体积上限")
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()  # 结构校验，拒绝伪装成图片的载荷
            with Image.open(io.BytesIO(data)) as valid:
                w, h = valid.size
    except (UnidentifiedImageError, OSError, ValueError) as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "图片内容无效") from e
    if w * h > settings.max_upload_pixels:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "图片像素超过上限")
    image_id = uuid.uuid4().hex
    put_bytes(image_id, data, owner=user)
    return {"image_id": image_id, "size": len(data), "width": w, "height": h}


@router.get("/{image_id}")
def read_image(image_id: str, user: str = Depends(get_current_user)):
    """我的空间深链取图：严格校验键格式与归属，非法一律 404。"""
    if not _KEY_ID.fullmatch(image_id) or not owner_allowed(owner_of(image_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "图片不存在")
    data = get_bytes(image_id)
    if data is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "图片不存在")
    return Response(content=data, media_type="application/octet-stream")
