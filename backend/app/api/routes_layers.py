"""服务端权威图层文档：revision 并发保护 + 快照撤销重做。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core import store
from app.core.security import get_current_user

router = APIRouter(prefix="/api/layers", tags=["layers"])


class LayerIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    visible: bool = True
    locked: bool = False
    opacity: float = Field(default=1.0, ge=0.0, le=1.0)


class DocumentIn(BaseModel):
    image_id: str = Field(min_length=1, max_length=64)
    revision: int | None = None
    layers: list[LayerIn] = Field(min_length=1, max_length=100)


class ImageIdIn(BaseModel):
    image_id: str = Field(min_length=1, max_length=64)


class SnapshotIn(ImageIdIn):
    result_id: str | None = Field(default=None, max_length=64)
    revision: int | None = None  # 有 layers 时必填，防旧标签覆盖新图层状态
    layers: list[LayerIn] = Field(default_factory=list, max_length=100)


def _guard(user: str, image_id: str) -> None:
    try:
        store.assert_image_owner(user, image_id)
    except KeyError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "图片不存在或无权访问")


@router.get("/doc")
def get_doc(image_id: str, user: str = Depends(get_current_user)):
    _guard(user, image_id)
    return store.get_layer_document(user, image_id)


@router.put("/doc")
def put_doc(body: DocumentIn, user: str = Depends(get_current_user)):
    _guard(user, image_id=body.image_id)
    try:
        return store.update_layer_document(
            user, body.image_id,
            [x.model_dump() for x in body.layers], body.revision,
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


@router.post("/snapshot")
def snapshot(body: SnapshotIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    if body.layers and body.revision is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "提交 layers 时必须带 revision")
    try:
        return store.snapshot_layers(
            user, body.image_id, body.result_id,
            [x.model_dump() for x in body.layers], body.revision,
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


@router.post("/undo")
def undo(body: ImageIdIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    return store.undo_layers(user, body.image_id)


@router.post("/redo")
def redo(body: ImageIdIn, user: str = Depends(get_current_user)):
    _guard(user, body.image_id)
    return store.redo_layers(user, body.image_id)
