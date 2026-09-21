"""图片上传路由。"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.api.deps import get_current_user
from app.core.store import put_bytes
from app.core.security import decode_token

router = APIRouter(prefix="/api/images", tags=["images"])


@router.post("/upload")
async def upload(file: UploadFile = File(...), user: str = Depends(get_current_user)):
    data = await file.read()
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "空文件")
    image_id = uuid.uuid4().hex
    put_bytes(image_id, data, owner=user)
    return {"image_id": image_id, "size": len(data)}
