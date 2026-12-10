"""存储客户端：PG(SQLAlchemy) / Redis / MinIO。

全部惰性初始化：mock 模式 / 测试下即使连不上也不影响 import 与核心链路。
SQLAlchemy engine 按当前 DATABASE_URL 惰性（重）建，便于测试切到临时 SQLite。
"""
from __future__ import annotations

import logging
from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_settings = get_settings()
_engine = None
_engine_url = ""
_SessionLocal = None


class Base(DeclarativeBase):
    pass


def _get_engine():
    """按当前配置获取 engine；URL 变化（如测试注入）时自动重建。"""
    global _engine, _engine_url, _SessionLocal
    url = get_settings().database_url
    if _engine is None or url != _engine_url:
        kwargs = {"future": True, "pool_pre_ping": True}
        if url.startswith("sqlite:"):
            # FastAPI 同步路由跑在线程池；允许连接跨线程复用
            kwargs["connect_args"] = {"check_same_thread": False}
        _engine = create_engine(url, **kwargs)
        _SessionLocal = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)
        _engine_url = url
    return _engine


def _get_session_factory():
    _get_engine()  # 确保 URL 变化后 factory 已重建
    return _SessionLocal


@contextmanager
def session_scope():
    session = _get_session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def init_db() -> None:
    # 项目/任务/持久化状态等业务表统一在此 create_all
    import app.models  # noqa: F401 触发表注册
    Base.metadata.create_all(_get_engine())
    _ensure_column("layer_document", "pages_json", "TEXT")
    # 模板中心筛选维度列（旧库幂等补列，不丢已有模板）
    for column in ("category", "industry", "festival", "promotion", "style",
                   "color", "layout", "ratio", "cover", "source_url", "source"):
        _ensure_column("template", column, "TEXT")
    # 模板导入载荷入库：运行时以数据库为准。
    # DB 不可用时降级为内存运行（与 backfill_legacy_owners 一致），不阻断启动。
    from app.core.true_layers import seed_templates
    try:
        seed_templates()
    except Exception as exc:  # pragma: no cover - 仅 DB 不可用时触发
        logger.warning("模板种子入库失败（DB 不可用？）：%s", exc)
    # 任务 88：历史归属回填（幂等）；局部 import 避免 store ↔ db 循环依赖。
    from app.core.store import backfill_legacy_owners
    backfill_legacy_owners()


def _ensure_column(table: str, column: str, ddl: str) -> None:
    """幂等补列（SQLite/PostgreSQL 通用），仅用于已存在表的新增可空列。"""
    from sqlalchemy import inspect, text

    eng = _get_engine()
    names = {c["name"] for c in inspect(eng).get_columns(table)}
    if column in names:
        return
    with eng.begin() as conn:
        conn.execute(text(f'ALTER TABLE {table} ADD COLUMN {column} {ddl}'))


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
