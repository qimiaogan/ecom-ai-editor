"""鉴权路由（演示账号 demo/demo1234）。"""
from __future__ import annotations

import re
import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, Field, field_validator

from app.core.config import get_settings
from app.core.security import UserExists, authenticate, create_access_token, register_user

router = APIRouter(prefix="/api/auth", tags=["auth"])

_rate_lock = threading.Lock()
_rate_hits: dict[str, deque[float]] = defaultdict(deque)


def _rate_limited(ip: str, limit: int) -> bool:
    """每个 IP 60 秒滑动窗口；limit<=0 一律拒绝（fail-closed）。"""
    if limit <= 0:
        return True
    now = time.monotonic()
    with _rate_lock:
        hits = _rate_hits[ip]
        while hits and now - hits[0] >= 60:
            hits.popleft()
        if len(hits) >= limit:
            return True
        hits.append(now)
        return False


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def _username(cls, v: str) -> str:
        if not re.fullmatch(r"[A-Za-z0-9_-]+", v):
            raise ValueError("用户名只允许字母、数字、下划线与短横线")
        return v

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        if len(v.encode("utf-8")) > 72:
            raise ValueError("密码不得超过 72 字节")
        return v


@router.post("/register")
def register(body: RegisterIn, request: Request):
    """多用户注册：白名单端点，只返回 JWT 与用户名，不回显 hash。"""
    settings = get_settings()
    if not settings.allow_registration:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "注册已关闭")
    if _rate_limited(request.client.host if request.client else "unknown",
                     settings.registration_rate_limit):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "注册过于频繁，请稍后重试")
    try:
        user = register_user(body.username, body.password)
    except UserExists as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e
    except Exception:
        # DB 故障不回显内部细节
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "注册服务暂不可用") from None
    return {"username": user, "access_token": create_access_token(user),
            "token_type": "bearer"}


@router.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends()):
    user = authenticate(form.username, form.password)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "用户名或密码错误")
    return {"access_token": create_access_token(user), "token_type": "bearer"}
