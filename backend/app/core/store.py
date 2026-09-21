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
import time
from datetime import date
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


# ---------- 背景素材库（bg-asset） ----------
_BG_PREFIX = "bg-asset:"
_ASSET_META: dict[str, dict] = {}  # asset_id -> {filename, content_type}（校准用元信息）


def put_asset(asset_id: str, data: bytes, owner: str, meta: dict | None = None) -> str:
    """上传背景素材；记录 owner（IDOR 防护基础）+ 可选元信息（校准用）。"""
    put_bytes(_BG_PREFIX + asset_id, data, owner=owner)
    if meta:
        _ASSET_META[asset_id] = meta
    return _BG_PREFIX + asset_id


def get_asset_image(asset_id: str) -> Optional[Image.Image]:
    return get_image(_BG_PREFIX + asset_id)


def asset_owner(asset_id: str) -> Optional[str]:
    """返回素材 owner；未记录则返回 None（向后兼容，不强制校验）。"""
    return owner_of(_BG_PREFIX + asset_id)


def delete_asset(asset_id: str, user: str) -> bool:
    """删除本人素材；存在与否 / 授权统一返回 False（防 IDOR 探测，@b7）。"""
    key = _BG_PREFIX + asset_id
    if owner_of(key) not in (None, user):
        return False
    if get_bytes(key) is None:
        return False
    _MEM.pop(key, None)
    _OWNERS.pop(key, None)
    c = _minio()
    if c:
        try:
            s = get_settings()
            c.remove_object(s.minio_bucket, _object_name(key))
        except Exception as e:
            logger.warning("删除 MinIO 素材对象失败：%s", e)
    return True


def list_assets(user: str) -> list[dict]:
    """列举本人素材（含尺寸）；owner 隔离，他人素材不可见。"""
    out: list[dict] = []
    for key, o in _OWNERS.items():
        if not key.startswith(_BG_PREFIX) or o != user:
            continue
        aid = key[len(_BG_PREFIX):]
        img = get_asset_image(aid)
        if img is None:
            continue
        out.append({
            "asset_id": aid,
            "width": img.width,
            "height": img.height,
            "filename": _ASSET_META.get(aid, {}).get("filename"),
            "content_type": _ASSET_META.get(aid, {}).get("content_type"),
        })
    return out


# ---------- 用量配额（usage-quota） ----------
_QUOTA: dict[str, dict] = {}  # user -> {"date": "YYYY-MM-DD", "count": int}


def _quota_record(user: str) -> dict:
    """取/建今日配额记录；跨日自动重置。"""
    today = date.today().isoformat()
    q = _QUOTA.get(user)
    if q is None or q["date"] != today:
        q = {"date": today, "count": 0}
        _QUOTA[user] = q
    return q


def remaining_quota(user: str) -> int:
    """返回用户今日剩余配额（跨日自动重置）。"""
    return get_settings().quota_daily - _quota_record(user)["count"]


def consume_quota(user: str, n: int = 1) -> bool:
    """尝试消耗 n 单位配额；不足则不改变状态并返回 False（调用方应返回 429）。"""
    q = _quota_record(user)
    if get_settings().quota_daily - q["count"] < n:
        return False
    q["count"] += n
    return True


# ---------- 编辑历史 / 审计（session-history-audit） ----------
_HISTORY: dict[str, list[dict]] = {}  # user -> [{ts, tool, image_id, result_id, meta}]


def log_edit(user: str, tool: str, image_id: str, result_id: str, meta: dict | None = None) -> None:
    """记录一次编辑操作（审计 + 撤销重做基线）。"""
    _HISTORY.setdefault(user, []).append({
        "ts": time.time(),
        "tool": tool,
        "image_id": image_id,
        "result_id": result_id,
        "meta": meta or {},
    })


def list_history(user: str, limit: int = 50) -> list[dict]:
    """列举本人编辑历史（最新在前）；limit 截断（≤200）。"""
    items = _HISTORY.get(user, [])
    return list(reversed(items[-limit:]))


def result_owner(result_id: str) -> str | None:
    """返回某结果图的 owner（撤销重做时校验归属，防 IDOR）。"""
    return owner_of(f"res:{result_id}")
