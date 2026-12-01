"""JWT 鉴权（契约安全铁律：auth/存储/签名改动必须过 security-reviewer）。"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import get_settings

_settings = get_settings()
_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
_oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# 演示用：内置一个测试账号（生产应走 DB + 注册）
_DEMO_USERS: dict[str, str] = {"demo": _pwd.hash("demo1234")}


def hash_password(raw: str) -> str:
    return _pwd.hash(raw)


def verify_password(raw: str, hashed: str) -> bool:
    return _pwd.verify(raw, hashed)


def create_access_token(sub: str, plan: str | None = None) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=_settings.access_token_expire_minutes)
    payload = {"sub": sub, "exp": exp, "plan": plan or get_settings().default_plan}
    return jwt.encode(payload, _settings.secret_key, algorithm="HS256")


def decode_token_payload(token: str | None) -> dict | None:
    if not token:
        return None
    try:
        return jwt.decode(token, _settings.secret_key, algorithms=["HS256"])
    except JWTError:
        return None


def decode_token(token: str | None) -> str | None:
    payload = decode_token_payload(token)
    return payload.get("sub") if payload else None


def get_current_plan(token: str = Depends(_oauth2)) -> str:
    """套餐来自服务端签发的 JWT claim；未知/缺失一律回落免费档。"""
    payload = decode_token_payload(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid or missing token")
    settings = get_settings()
    limits = settings.quota_limits
    assignments = settings.plan_assignments
    if assignments:
        plan = assignments.get(payload["sub"])  # 配置订阅后，未分配用户不得自述高档
    else:
        plan = payload.get("plan")
    return plan if isinstance(plan, str) and plan in limits else "free"


def get_current_user(token: str = Depends(_oauth2)) -> str:
    sub = decode_token(token)
    if not sub:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid or missing token")
    return sub


def authenticate(username: str, password: str) -> str | None:
    hashed = _DEMO_USERS.get(username)
    if hashed and verify_password(password, hashed):
        return username
    return None
