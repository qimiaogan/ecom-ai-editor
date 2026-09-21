"""存储客户端：PG(SQLAlchemy) / Redis / MinIO。

全部惰性初始化：mock 模式 / 测试下即使连不上也不影响 import 与核心链路。
"""
from __future__ import annotations

from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import get_settings

_settings = get_settings()
_engine = create_engine(_settings.database_url, future=True, pool_pre_ping=True)
_SessionLocal = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


@contextmanager
def session_scope():
    session = _SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def init_db() -> None:
    # 项目/任务等业务表在此 create_all（M0 仅建表占位）
    import app.models  # noqa: F401 触发表注册
    Base.metadata.create_all(_engine)


# ---- Redis / MinIO：lazy，连接失败仅在使用时报错 ----
def get_redis():
    import redis  # lazy

    return redis.from_url(_settings.redis_url, decode_responses=True)


def get_minio():
    from minio import Minio  # lazy

    return Minio(
        _settings.minio_endpoint,
        access_key=_settings.minio_access_key,
        secret_key=_settings.minio_secret_key,
        secure=_settings.minio_secure,
    )
