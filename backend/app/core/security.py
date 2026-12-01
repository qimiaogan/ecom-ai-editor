"""JWT 鉴权（契约安全铁律：auth/存储/签名改动必须过 security-reviewer）。"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core import store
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


def create_access_token(sub: str, plan: str | None = None, pv: int | None = None) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=_settings.access_token_expire_minutes)
    payload = {
        "sub": sub, "exp": exp,
        "plan": plan or store.user_plan(sub)[0],
        # pv = plan version；None 时取服务端当前版本（登录签发）
        "pv": store.plan_version(sub) if pv is None else pv,
    }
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


def _valid_payload(token: str | None) -> dict:
    """校验 JWT + 套餐版本；版本落后（套餐已变更）一律作废。"""
    payload = decode_token_payload(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid or missing token")
    try:
        token_pv = int(payload.get("pv", 0))
    except (TypeError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid token") from None
    if token_pv != store.plan_version(payload["sub"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "token 已因套餐变更作废，请重新登录")
    return payload


def get_current_plan(token: str = Depends(_oauth2)) -> str:
    """套餐以服务端订阅状态为准；JWT 仅作身份与版本校验。"""
    payload = _valid_payload(token)
    return store.effective_plan(payload["sub"], payload.get("plan"))


def get_current_user(token: str = Depends(_oauth2)) -> str:
    return _valid_payload(token)["sub"]


def get_current_admin(token: str = Depends(_oauth2)) -> str:
    """计费管理端点：必须为服务端配置的管理员，默认无人（fail-closed）。"""
    sub = get_current_user(token)
    if sub not in get_settings().admin_set:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "需要管理员权限")
    return sub


def authenticate(username: str, password: str) -> str | None:
    """演示账号登录；管理员必须使用独立配置的管理员口令 hash（不与 demo 共用）。"""
    settings = get_settings()
    if username in settings.admin_set:
        admin_hash = settings.admin_password_hash
        if admin_hash and verify_password(password, admin_hash):
            return username
        return None
    hashed = _DEMO_USERS.get(username)
    if hashed and verify_password(password, hashed):
        return username
    return None
