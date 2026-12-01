"""订阅计费管理端点（服务端签发/变更 + 审计；需管理员 JWT）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field

from app.core.security import get_current_admin, get_current_user
from app.core.store import change_plan, list_billing_audit, user_plan

router = APIRouter(prefix="/api/billing", tags=["billing"])
_oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


class PlanChangeIn(BaseModel):
    user: str = Field(min_length=1, max_length=64)
    plan: str = Field(min_length=1, max_length=32)


@router.get("/plan")
def my_plan(user: str = Depends(get_current_user)):
    plan, version = user_plan(user)
    return {"user": user, "plan": plan, "version": version}


@router.post("/plan")
def set_plan(body: PlanChangeIn, actor: str = Depends(get_current_admin)):
    if actor == body.user:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "管理员不得修改自己的套餐")
    try:
        return change_plan(body.user, body.plan, actor)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    except RuntimeError as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(e))


@router.get("/audit")
def audit(actor: str = Depends(get_current_admin)):
    try:
        return {"items": list_billing_audit()}
    except RuntimeError as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(e))


@router.get("/status")
def plan_status(token: str = Depends(_oauth2)):
    """旧 token（套餐已变更）也能读取本人套餐状态，供前端提示重新登录；不暴露他人信息。"""
    from app.core.security import decode_token_payload

    payload = decode_token_payload(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid or missing token")
    plan, version = user_plan(payload["sub"])
    return {"user": payload["sub"], "plan": plan, "version": version}
