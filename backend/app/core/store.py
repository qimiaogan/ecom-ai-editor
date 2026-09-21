"""图片存储层：优先共用中间件栈 MinIO（D:\\infra），不可用时降级内存。

设计要点
- 所有读写走统一入口 put_bytes / get_bytes / put_image / get_image。
- MinIO 为唯一持久源；内存仅作二级缓存 + 离线降级（mock / CI）。
- 桶不存在时自动创建（业务初始化由本项目负责，共用栈不预建桶）。
- 连接失败不抛异常，记录后降级，保证离线链路仍可跑。
"""
from __future__ import annotations

import io
import logging
from typing import Optional

from PIL import Image

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_MEM: dict[str, bytes] = {}
_OWNERS: dict[str, str] = {}   # 资源 owner（用户 sub）；向后兼容：未记录则不强制校验
_client = None


def _minio():
    """惰性获取 MinIO 客户端；失败返回 None（自动降级内存）。"""
    global _client
    if _client is not None:
        return _client
    try:
        from minio import Minio

        s = get_settings()
        _client = Minio(
            s.minio_endpoint,
            access_key=s.minio_access_key,
            secret_key=s.minio_secret_key,
            secure=s.minio_secure,
        )
        if not _client.bucket_exists(s.minio_bucket):
            _client.make_bucket(s.minio_bucket)
            logger.info("已创建 MinIO 桶：%s", s.minio_bucket)
        return _client
    except Exception as e:  # 中间件不可用时降级
        logger.warning("MinIO 不可用，降级为内存存储：%s", e)
        _client = False  # 标记已尝试过，避免每次重试
        return None


def _object_name(key: str) -> str:
    return key.replace(":", "/")


# ---------- 字节 ----------
def put_bytes(key: str, data: bytes, owner: Optional[str] = None) -> str:
    _MEM[key] = data
    if owner is not None:
        _OWNERS[key] = owner
    c = _minio()
    if c:
        try:
            s = get_settings()
            c.put_object(
                s.minio_bucket, _object_name(key), io.BytesIO(data),
                length=len(data), content_type="image/png",
            )
        except Exception as e:
            logger.warning("写入 MinIO 失败，仅保留内存：%s", e)
    return key


def owner_of(key: str) -> Optional[str]:
    """返回资源 owner（用户 sub）；未记录则为 None（向后兼容，不强制校验）。"""
    return _OWNERS.get(key)


def get_bytes(key: str) -> Optional[bytes]:
    if key in _MEM:
        return _MEM[key]
    c = _minio()
    if c:
        try:
            s = get_settings()
            resp = c.get_object(s.minio_bucket, _object_name(key))
            data = resp.read()
            resp.close()
            resp.release_conn()
            _MEM[key] = data
            return data
        except Exception as e:
            logger.debug("MinIO 读取失败：%s", e)
    return None


# ---------- PIL ----------
def put_image(key: str, img: Image.Image, fmt: str = "PNG", owner: Optional[str] = None) -> str:
    buf = io.BytesIO()
    img.save(buf, fmt)
    return put_bytes(key, buf.getvalue(), owner=owner)


def get_image(key: str) -> Optional[Image.Image]:
    data = get_bytes(key)
    if not data:
        return None
    return Image.open(io.BytesIO(data)).convert("RGB")
