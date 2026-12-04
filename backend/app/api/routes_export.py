"""导出路由（契约 MF3：PNG 导出 + 结果查看）。"""
from __future__ import annotations

import io

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from PIL import Image

from app.api.deps import get_current_user
from app.core.store import get_bytes, get_image, owner_allowed, result_owner

router = APIRouter(prefix="/api/export", tags=["export"])


def _check_owner(result_id: str, user: str) -> None:
    # A01：与 /api/results/{id} 一致，存在与否/授权统一 404。
    if not owner_allowed(result_owner(result_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")


@router.get("/{result_id}")
def export_png(
    result_id: str,
    fmt: str = Query("PNG"),
    x: float = Query(0.0),
    y: float = Query(0.0),
    scale: float = Query(1.0),
    rotation: float = Query(0.0),
    user: str = Depends(get_current_user),
):
    _check_owner(result_id, user)
    img = get_image(f"res:{result_id}")
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "result_id 不存在")
    # P0-2：变换参数越界 clamp，显式不崩；作用 = 平移 → 旋转 → 缩放
    x = max(-img.width, min(img.width, x))
    y = max(-img.height, min(img.height, y))
    scale = max(0.1, min(5.0, scale))
    rotation = ((rotation + 180) % 360) - 180
    if x or y or scale != 1.0 or rotation:
        import math
        w, h = img.size
        center = (w / 2, h / 2)
        rad = math.radians(rotation)
        cos, sin = math.cos(rad) * scale, math.sin(rad) * scale
        matrix = (cos, sin, x, -sin, cos, y)
        img = img.transform(img.size, Image.Transform.AFFINE, matrix,
                            resample=Image.Resampling.BICUBIC,
                            fillcolor=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, fmt)
    return Response(buf.getvalue(), media_type=f"image/{fmt.lower()}")


@router.get("/{result_id}/raw")
def raw(result_id: str, user: str = Depends(get_current_user)):
    _check_owner(result_id, user)
    data = get_bytes(f"res:{result_id}")
    if not data:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "result_id 不存在")
    return Response(data, media_type="image/png")
