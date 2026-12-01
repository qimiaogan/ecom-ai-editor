"""编辑历史与结果检索（撤销重做 / 审计）。

- GET /api/history            列举本人编辑历史（最新在前，limit 截断）
- GET /api/results/{result_id} 取回某次结果图（owner 隔离，撤销重做用）
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.deps import get_current_user
from app.core.store import get_bytes, list_history, owner_allowed, result_owner

router = APIRouter(prefix="/api", tags=["history"])


@router.get("/history")
def get_history(limit: int = 50, user: str = Depends(get_current_user)):
    if limit <= 0 or limit > 200:
        limit = 50
    return {"history": list_history(user, limit)}


@router.get("/results/{result_id}")
def get_result(result_id: str, user: str = Depends(get_current_user)):
    # A01：结果图归属校验；存在与否与授权统一 404，避免泄露素材是否存在
    if not owner_allowed(result_owner(result_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    data = get_bytes(f"res:{result_id}")
    if not data:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    return Response(content=data, media_type="image/png")
