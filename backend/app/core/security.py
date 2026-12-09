"""JWT 鉴权（契约安全铁律：auth/存储/签名改动必须过 security-reviewer）。"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core import db, store
from app.core.config import get_settings

_settings = get_settings()
_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
_oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# 演示用：内置一个测试账号（生产应走 DB + 注册）
_DEMO_USERS: dict[str, str] = {"demo": _pwd.hash("demo1234")}


def validate_password(raw: str) -> str:
    """bcrypt 只取前 72 字节：显式拒绝超长口令，避免静默截断。"""
    if len(raw.encode("utf-8")) > 72:
        raise ValueError("密码不得超过 72 字节")
    return raw


def hash_password(raw: str) -> str:
    return _pwd.hash(validate_password(raw))


def verify_password(raw: str, hashed: str) -> bool:
    return _pwd.verify(raw, hashed)


class UserExists(ValueError):
    """用户名已被占用（注册端点映射 409）。"""


def registration_rate_limited(ip: str, limit: int, window_seconds: int = 60) -> bool:
    """注册限流：DB 原子 upsert 为事实源，多 worker 并发不绕过。

    - limit<=0 → True（路由 429，fail-closed）
    - DB 故障 → 抛（路由 503，不静默放行）
    - 固定窗口桶 + `ON CONFLICT DO UPDATE RETURNING`：判限与计数在单条语句完成。
    """
    import time

    from sqlalchemy import text

    from app.models import RegistrationWindow

    if limit <= 0:
        return True
    now = time.time()
    bucket = int(now // window_seconds)
    with db.session_scope() as s:
        s.query(RegistrationWindow).filter(
            RegistrationWindow.bucket < bucket - 1
        ).delete(synchronize_session=False)
        attempts = s.execute(text(
            "INSERT INTO registration_windows (ip, bucket, attempts) "
            "VALUES (:ip, :bucket, 1) "
            "ON CONFLICT(ip, bucket) DO UPDATE SET attempts = registration_windows.attempts + 1 "
            "RETURNING attempts"
        ), {"ip": ip, "bucket": bucket}).scalar()
    if attempts is None:  # RETURNING 异常应 fail-closed，不静默按 0 放行
        raise RuntimeError("注册限流计数未返回")
    return int(attempts) > limit


def register_user(username: str, password: str) -> str:
    """创建注册用户：只落 bcrypt hash，用户名唯一由 DB 主键保证。"""
    import time

    from app.models import User

    reserved = {"demo", "system", "__system__", *(u.casefold() for u in get_settings().admin_set)}
    if username.casefold() in reserved:
        raise UserExists("用户名已被保留")
    with db.session_scope() as s:
        if s.query(User).filter(User.username == username).first():
            raise UserExists("用户名已存在")
        s.add(User(username=username, password_hash=hash_password(password),
                   created_at=time.time()))
    return username


def _registered_hash(username: str) -> str | None:
    """查注册用户密码 hash；DB 不可用时返回 None（登录拒绝，不静默放行）。"""
    try:
        from app.models import User

        with db.session_scope() as s:
            row = s.query(User).filter(User.username == username).first()
            return row.password_hash if row else None
    except Exception:
        return None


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
    try:
        raw = validate_password(password)
    except ValueError:
        return None
    hashed = _DEMO_USERS.get(username) or _registered_hash(username)
    if hashed and verify_password(raw, hashed):
        return username
    return None
