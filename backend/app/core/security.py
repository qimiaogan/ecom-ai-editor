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


def create_access_token(sub: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=_settings.access_token_expire_minutes)
    return jwt.encode({"sub": sub, "exp": exp}, _settings.secret_key, algorithm="HS256")


def decode_token(token: str | None) -> str | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, _settings.secret_key, algorithms=["HS256"])
        return payload.get("sub")
    except JWTError:
        return None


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
