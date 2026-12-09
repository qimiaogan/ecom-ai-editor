"""图片存储层：MinIO 存字节；PostgreSQL 存 owner / quota / asset_meta。

设计要点
- 所有读写走统一入口 put_bytes / get_bytes / put_image / get_image。
- MinIO 为字节的唯一持久源；内存仅作二级缓存 + 离线降级（mock / CI）。
- 归属、配额、素材元信息写穿到 DB；进程启动时把 DB 状态灌回内存镜像。
- DB 不可用时只记日志并降级内存，不阻断离线链路；测试环境必须断言 DB 落库。
- 桶不存在时自动创建（业务初始化由本项目负责，共用栈不预建桶）。
"""
from __future__ import annotations

import io
import json
import logging
import threading
import time
from datetime import date
from typing import Optional

from PIL import Image

from app.core import db as _db
from app.core.config import get_settings

logger = logging.getLogger(__name__)

_MEM: dict[str, bytes] = {}
_OWNERS: dict[str, str] = {}   # 资源 owner（用户 sub）；向后兼容：未记录则不强制校验
_client = None


def _models():
    from app import models
    return models


def _load_state_from_db() -> None:
    """进程启动时把持久化状态灌回内存镜像；DB 不可用则保持空镜像（降级）。"""
    try:
        m = _models()
        today = date.today().isoformat()
        with _db.session_scope() as s:
            for key, owner in s.query(m.ResourceOwner.key, m.ResourceOwner.owner):
                _OWNERS[key] = owner
            for user, day, count, daily_limit in s.query(
                m.QuotaUsage.user, m.QuotaUsage.day,
                m.QuotaUsage.count, m.QuotaUsage.daily_limit,
            ):
                # 保留每行记录的上限：套餐升级/降级时与请求档位比对即自动重置
                if day == today:
                    _QUOTA[user] = {"date": day, "count": count, "limit": daily_limit}
            for aid, filename, content_type in s.query(
                m.AssetMeta.asset_id, m.AssetMeta.filename, m.AssetMeta.content_type,
            ):
                _ASSET_META[aid] = {"filename": filename, "content_type": content_type}
            for user, plan, version in s.query(
                m.UserPlan.user, m.UserPlan.plan, m.UserPlan.version,
            ):
                _PLANS[user] = (plan, version)
            # 编辑历史：按 id 升序（=写入顺序）回放，每人只留最近 _HISTORY_LIMIT 条
            for user, ts, tool, image_id, result_id, raw_meta in s.query(
                m.EditHistory.user, m.EditHistory.ts, m.EditHistory.tool,
                m.EditHistory.image_id, m.EditHistory.result_id, m.EditHistory.meta,
            ).order_by(m.EditHistory.id):
                _HISTORY.setdefault(user, []).append({
                    "ts": ts, "tool": tool, "image_id": image_id,
                    "result_id": result_id, "meta": _loads_meta(raw_meta),
                })
            for user, items in _HISTORY.items():
                cap = _history_memory_limit()
                if len(items) > cap:
                    del items[:-cap]
    except Exception as e:  # DB 不可用 → 内存降级
        logger.debug("持久化状态不可用，使用内存镜像：%s", e)


def _persist_owner(key: str, owner: str) -> None:
    try:
        m = _models()
        with _db.session_scope() as s:
            row = s.get(m.ResourceOwner, key)
            if row is None:
                s.add(m.ResourceOwner(key=key, owner=owner))
            elif row.owner != owner:
                row.owner = owner
    except Exception as e:
        logger.warning("owner 持久化失败，仅保留内存：%s", e)


def _forget_state(key: str, asset_id: str | None = None) -> None:
    """删除归属（及素材元信息）的持久化记录。"""
    try:
        m = _models()
        with _db.session_scope() as s:
            row = s.get(m.ResourceOwner, key)
            if row is not None:
                s.delete(row)
            if asset_id is not None:
                meta = s.get(m.AssetMeta, asset_id)
                if meta is not None:
                    s.delete(meta)
    except Exception as e:
        logger.warning("归属/元信息删除持久化失败，仅清理内存：%s", e)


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


# ---------- 订阅套餐（billing） ----------
_PLANS: dict[str, tuple[str, int]] = {}   # user -> (plan, version) 仅作 DB 故障时的 dev 回退


def _plan_from_db(user: str) -> tuple[str, int]:
    """套餐/版本以 DB 为唯一事实源（多 worker / 重启都读到同一值）。"""
    try:
        m = _models()
        with _db.session_scope() as s:
            row = s.query(m.UserPlan).filter(m.UserPlan.user == user).first()
            if row:
                return row.plan, row.version
    except Exception as e:
        if get_settings().app_env != "dev":
            logger.error("生产环境订阅状态不可读，拒绝请求：%s", e)
            raise RuntimeError("订阅状态不可用") from e
        logger.warning("订阅状态读取失败，dev 回退内存镜像：%s", e)
        if user in _PLANS:
            return _PLANS[user]
    return get_settings().default_plan, 0


def plan_version(user: str) -> int:
    """JWT 里的 pv 必须等于当前版本，否则 token 已作废。"""
    return _plan_from_db(user)[1]


def user_plan(user: str) -> tuple[str, int]:
    return _plan_from_db(user)


def effective_plan(user: str, claim_plan: str | None = None) -> str:
    """服务端订阅优先；无订阅记录时才使用 JWT claim（本机演示）。"""
    stored, _ = _plan_from_db(user)
    if stored != get_settings().default_plan:
        return stored
    assignments = get_settings().plan_assignments
    if assignments:
        return assignments.get(user, "free")
    return claim_plan if claim_plan in get_settings().quota_limits else "free"


def change_plan(user: str, plan: str, actor: str) -> dict:
    """变更套餐：版本 +1（旧 token 作废）+ 写审计；DB 不可用则拒绝。"""
    limits = get_settings().quota_limits
    if plan not in limits:
        raise ValueError("未知套餐")
    try:
        m = _models()
        with _db.session_scope() as s:
            row = s.query(m.UserPlan).filter(m.UserPlan.user == user).first()
            old = row.plan if row else "free"
            version = (row.version if row else 0) + 1
            if row is None:
                s.add(m.UserPlan(user=user, plan=plan, version=version, updated_at=time.time()))
            else:
                row.plan, row.version, row.updated_at = plan, version, time.time()
            s.add(m.BillingAudit(
                actor=actor, target_user=user, from_plan=old,
                to_plan=plan, ts=time.time(),
            ))
    except Exception as e:
        logger.warning("套餐变更落库失败，拒绝执行：%s", e)
        raise RuntimeError("套餐存储不可用") from e
    _PLANS[user] = (plan, version)
    return {"user": user, "plan": plan, "version": version, "from_plan": old}


def list_billing_audit(limit: int = 50) -> list[dict]:
    try:
        m = _models()
        with _db.session_scope() as s:
            rows = s.query(m.BillingAudit).order_by(m.BillingAudit.id.desc()).limit(limit).all()
            return [{
                "id": r.id, "actor": r.actor, "target_user": r.target_user,
                "from_plan": r.from_plan, "to_plan": r.to_plan, "ts": r.ts,
            } for r in rows]
    except Exception as e:
        logger.error("审计日志读取失败（fail-closed）：%s", e)
        raise RuntimeError("审计日志不可用") from e


# ---------- 字节 ----------
def put_bytes(key: str, data: bytes, owner: Optional[str] = None) -> str:
    _MEM[key] = data
    if owner is not None:
        _OWNERS[key] = owner
        _persist_owner(key, owner)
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


def owner_allowed(owner: Optional[str], user: str) -> bool:
    """严格模式下无归属记录一律拒绝（防 DB 写穿失败后 IDOR），dev 默认宽松兼容。

    构造期 validator 强制 prod 的 owner_strict；此处再按 app_env 判定，防运行时热改配置绕过。
    """
    if owner is None:
        settings = get_settings()
        return not (settings.owner_strict or settings.app_env != "dev")
    return owner == user


def backfill_owner(key: str, user: str) -> None:
    """回填旧资源的归属记录（一次性迁移入口）。"""
    _OWNERS[key] = user
    _persist_owner(key, user)


_OWNER_BACKFILL_KEY = "__owner_backfill_v1__"


def _reload_owners_from_db() -> None:
    """只重灌 owner 镜像：回填跳过的 worker 补上其他 worker 刚提交的归属。"""
    try:
        m = _models()
        with _db.session_scope() as s:
            for key, owner in s.query(m.ResourceOwner.key, m.ResourceOwner.owner):
                _OWNERS[key] = owner
    except Exception as e:
        logger.warning("owner 镜像重灌失败：%s", e)


def backfill_legacy_owners() -> int:
    """从权威表一次性回填历史资源归属（供生产开启 owner_strict 前迁移）。

    权威来源：edit_history(_archive) 的 image_id / res:<result_id>、layer_document /
    layer_snapshot 的 image_id、asset_meta 的 bg-asset:<asset_id>。完成标记落
    resource_owner 哨兵行，之后启动直接跳过；单事务批量写入，避免逐 key 提交。
    """
    from sqlalchemy.exc import IntegrityError

    m = _models()
    try:
        with _db.session_scope() as s:
            if s.get(m.ResourceOwner, _OWNER_BACKFILL_KEY) is not None:
                # 另一 worker 已完成迁移：本进程可能在其 commit 前加载过镜像，需补灌归属。
                _reload_owners_from_db()
                return 0
            candidates: dict[str, str] = {}
            for q in (
                s.query(m.EditHistory.user, m.EditHistory.image_id, m.EditHistory.result_id),
                s.query(m.EditHistoryArchive.user, m.EditHistoryArchive.image_id,
                        m.EditHistoryArchive.result_id),
            ):
                for row in q.yield_per(500):
                    candidates.setdefault(row[1], row[0])
                    if row[2]:
                        candidates.setdefault(f"res:{row[2]}", row[0])
            for q in (
                s.query(m.LayerDocument.user, m.LayerDocument.image_id),
                s.query(m.LayerSnapshot.user, m.LayerSnapshot.image_id),
            ):
                for user, image_id in q.yield_per(500):
                    candidates.setdefault(image_id, user)
            for aid, owner in s.query(m.AssetMeta.asset_id, m.AssetMeta.owner).yield_per(500):
                candidates.setdefault(f"{_BG_PREFIX}{aid}", owner)
            existing = {r[0] for r in s.query(m.ResourceOwner.key)}
            new_rows = [
                m.ResourceOwner(key=key, owner=_OWNERS.get(key, owner))
                for key, owner in candidates.items()
                if key not in existing and owner and _OWNERS.get(key, owner)
            ]
            s.add_all(new_rows)
            s.add(m.ResourceOwner(key=_OWNER_BACKFILL_KEY, owner="system"))
    except IntegrityError:
        # 并发下另一 worker 已写标记/部分 key：整批回滚，补灌其已提交的归属。
        logger.info("归属回填并发冲突，本轮跳过")
        _reload_owners_from_db()
        return 0
    except Exception as e:
        logger.warning("历史归属回填失败（下次启动幂等重试）：%s", e)
        _reload_owners_from_db()
        return 0
    for row in new_rows:
        _OWNERS[row.key] = row.owner
    return len(new_rows)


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


def _persist_asset_meta(asset_id: str, meta: dict, owner: str) -> None:
    try:
        m = _models()
        with _db.session_scope() as s:
            row = s.get(m.AssetMeta, asset_id)
            if row is None:
                s.add(m.AssetMeta(
                    asset_id=asset_id,
                    filename=meta.get("filename"),
                    content_type=meta.get("content_type"),
                    owner=owner,
                ))
            else:
                row.filename = meta.get("filename")
                row.content_type = meta.get("content_type")
                row.owner = owner
    except Exception as e:
        logger.warning("素材元信息持久化失败，仅保留内存：%s", e)


def put_asset(asset_id: str, data: bytes, owner: str, meta: dict | None = None) -> str:
    """上传背景素材；记录 owner（IDOR 防护基础）+ 可选元信息（校准用）。"""
    put_bytes(_BG_PREFIX + asset_id, data, owner=owner)
    if meta:
        _ASSET_META[asset_id] = meta
        _persist_asset_meta(asset_id, meta, owner)
    return _BG_PREFIX + asset_id


def get_asset_image(asset_id: str) -> Optional[Image.Image]:
    return get_image(_BG_PREFIX + asset_id)


def asset_owner(asset_id: str) -> Optional[str]:
    """返回素材 owner；未记录则返回 None（向后兼容，不强制校验）。"""
    return owner_of(_BG_PREFIX + asset_id)


def delete_object(key: str, user: str, asset_id: str | None = None) -> bool:
    """按内部 key 删除本人对象；不存在或越权统一返回 False（防 IDOR 探测）。

    key 用 store 内部命名（'res:<id>' / 'bg-asset:<id>' / 裸 image id）；
    MinIO 对象名由 _object_name 统一归一化，禁止调用方直接传对象名。
    """
    if not owner_allowed(owner_of(key), user):
        return False
    if get_bytes(key) is None:
        return False
    _MEM.pop(key, None)
    _OWNERS.pop(key, None)
    if asset_id is not None:
        _ASSET_META.pop(asset_id, None)
    _forget_state(key, asset_id)
    c = _minio()
    if c:
        try:
            c.remove_object(get_settings().minio_bucket, _object_name(key))
        except Exception as e:
            logger.warning("删除 MinIO 对象失败：%s", e)
    return True


def delete_asset(asset_id: str, user: str) -> bool:
    """删除本人素材；存在与否 / 授权统一返回 False（防 IDOR 探测，@b7）。"""
    return delete_object(_BG_PREFIX + asset_id, user, asset_id)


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
# limit 记录**历史最高档额度**（高水位），用于阻止「升级→降级→再升级」反复清零。
_QUOTA: dict[str, dict] = {}  # user -> {"date": "YYYY-MM-DD", "count": int, "limit": int}
# 内存镜像中没有当日记录的用户一律从 0 起算；冷启动时镜像由 DB 灌入，跨重启不受影响。
_QUOTA_FRESH: set[str] = set()
_QUOTA_LOCK = threading.Lock()  # 同进程内串行化 check-then-act；跨进程由 DB 行锁保证


def _quota_record(user: str, limit: int | None = None) -> dict:
    """取/建今日配额记录；仅跨日或**升级**时重置，降级保留用量。"""
    today = date.today().isoformat()
    requested = get_settings().quota_daily if limit is None else limit
    q = _QUOTA.get(user)
    if q is None or q["date"] != today:
        q = {"date": today, "count": 0, "limit": requested}
        _QUOTA[user] = q
        _QUOTA_FRESH.add(user)
    elif requested > q.get("limit", requested):
        q["count"] = 0
        q["limit"] = requested
        _QUOTA_FRESH.add(user)
    else:
        q["limit"] = max(q.get("limit", requested), requested)  # 维持高水位
    return q


def _consume_quota_in_db(
    user: str, day: str, n: int, limit: int, fresh: bool = False,
) -> tuple[bool, int] | None:
    """事务内原子扣减：PG 用 FOR UPDATE 锁行防并发超发；DB 故障返回 None。"""
    from sqlalchemy.exc import IntegrityError

    m = _models()

    def _locked_row(s):
        return (
            s.query(m.QuotaUsage)
            .filter(m.QuotaUsage.user == user, m.QuotaUsage.day == day)
            .with_for_update()
            .one_or_none()
        )

    try:
        with _db.session_scope() as s:
            row = _locked_row(s)
            if row is None:
                try:
                    with s.begin_nested():
                        s.add(m.QuotaUsage(user=user, day=day, count=0, daily_limit=limit))
                except IntegrityError:
                    pass  # 并发下已被其他事务插入，继续按现有行扣减
                row = _locked_row(s)
            if fresh or row.daily_limit < limit:
                row.count = 0  # 仅新建记录 / 升级 → 重置；降级保留用量
            row.daily_limit = max(row.daily_limit, limit)  # 高水位防切档清零
            allowed = row.count + n <= limit
            if allowed:
                row.count += n
            return allowed, row.count
    except Exception as e:
        logger.warning("配额持久化失败，降级内存计数：%s", e)
        return None


def remaining_quota(user: str, limit: int | None = None) -> int:
    """纯读：返回用户今日剩余配额，绝不能因查询而重置计数（GET /usage 依赖此语义）。"""
    today = date.today().isoformat()
    requested = get_settings().quota_daily if limit is None else limit
    q = _QUOTA.get(user)
    if q is None or q["date"] != today or requested > q.get("limit", requested):
        return requested
    return max(0, requested - q["count"])


def consume_quota(user: str, n: int = 1, limit: int | None = None) -> bool:
    """尝试消耗 n 单位配额；不足则不改变状态并返回 False（调用方应返回 429）。"""
    with _QUOTA_LOCK:
        requested = get_settings().quota_daily if limit is None else limit
        q = _quota_record(user, requested)
        fresh = user in _QUOTA_FRESH
        _QUOTA_FRESH.discard(user)
        result = _consume_quota_in_db(user, q["date"], n, requested, fresh=fresh)
        if result is None:  # DB 不可用
            s = get_settings()
            # 只有「dev + 本地 SQLite」才允许内存降级；一旦配置外部 DB 或生产环境即 fail-closed
            if s.app_env != "dev" or not s.database_url.startswith("sqlite:"):
                logger.error("配额存储不可用，拒绝执行（fail-closed）")
                return False
            if requested - q["count"] < n:  # dev 离线链路降级内存
                return False
            q["count"] += n
            return True
        ok, count = result
        q["count"] = count  # 以 DB 为准，吸收并发扣减结果
        return ok


def refund_quota(user: str, n: int = 1) -> None:
    """对称退还配额：仅用于「已扣费但请求失败未产出」的补偿，不许用于绕过限额。"""
    with _QUOTA_LOCK:
        today = date.today().isoformat()
        q = _QUOTA.get(user)
        if q is None or q["date"] != today:
            return
        m = _models()
        try:
            with _db.session_scope() as s:
                row = s.query(m.QuotaUsage).filter(
                    m.QuotaUsage.user == user, m.QuotaUsage.day == today,
                ).with_for_update().one_or_none()
                if row is not None:
                    row.count = max(0, row.count - n)
                    q["count"] = row.count
                    return
        except Exception as e:
            logger.warning("配额退还持久化失败，仅调整内存镜像：%s", e)
        q["count"] = max(0, q["count"] - n)


# ---------- 编辑历史 / 审计（session-history-audit） ----------
_HISTORY: dict[str, list[dict]] = {}  # user -> [{ts, tool, image_id, result_id, meta}]
_HISTORY_LIMIT = 200  # 每人内存镜像硬上限（DB 活跃表另按配置上限裁剪）


def _history_memory_limit() -> int:
    """内存镜像与活跃表上限对齐，但不超过硬上限 200。"""
    return max(1, min(_HISTORY_LIMIT, get_settings().history_max_per_user))


def _loads_meta(raw: str | None) -> dict:
    """meta 列是 JSON 字符串；脏数据不阻断启动。"""
    if not raw:
        return {}
    try:
        loaded = json.loads(raw)
    except (TypeError, ValueError):
        return {}
    return loaded if isinstance(loaded, dict) else {}


def _persist_history(user: str, entry: dict) -> None:
    """编辑历史写穿到 DB；失败只记日志（内存镜像仍可用）。"""
    try:
        m = _models()
        with _db.session_scope() as s:
            s.add(m.EditHistory(
                user=user,
                ts=entry["ts"],
                tool=entry["tool"],
                image_id=entry["image_id"],
                result_id=entry["result_id"],
                meta=json.dumps(entry["meta"], ensure_ascii=False),
            ))
    except Exception as e:
        logger.warning("编辑历史持久化失败，仅保留内存：%s", e)


def log_edit(user: str, tool: str, image_id: str, result_id: str, meta: dict | None = None) -> None:
    """记录一次编辑操作（审计 + 撤销重做基线）：先落内存，再写穿 DB。"""
    entry = {
        "ts": time.time(),
        "tool": tool,
        "image_id": image_id,
        "result_id": result_id,
        "meta": meta or {},
    }
    items = _HISTORY.setdefault(user, [])
    items.append(entry)
    cutoff = time.time() - get_settings().history_retention_days * 86400
    cap = _history_memory_limit()
    items[:] = [e for e in items if e["ts"] >= cutoff][-cap:]
    _persist_history(user, entry)
    prune_history(user)


def prune_history(user: str) -> int:
    """把超出条数/天数上限的历史行搬到归档表；返回归档条数。

    活跃表与内存镜像只保留 `history_max_per_user` 条 / `history_retention_days` 天；
    归档表保留原 id 与 meta，审计可查但不进入撤销重做回放。DB 不可用时只做内存裁剪。
    """
    s = get_settings()
    cutoff = time.time() - s.history_retention_days * 86400
    items = _HISTORY.get(user, [])
    cap = _history_memory_limit()
    items[:] = [e for e in items if e["ts"] >= cutoff][-cap:]
    try:
        m = _models()
        with _db.session_scope() as sess:
            rows = sess.query(m.EditHistory).filter(m.EditHistory.user == user).order_by(
                m.EditHistory.id
            ).all()
            overflow = rows[:-s.history_max_per_user] if len(rows) > s.history_max_per_user else []
            stale = [r for r in rows if r.ts < cutoff]
            archive = list({r.id: r for r in overflow + stale}.values())
            for row in archive:
                sess.add(m.EditHistoryArchive(
                    id=row.id, user=row.user, ts=row.ts, tool=row.tool,
                    image_id=row.image_id, result_id=row.result_id, meta=row.meta,
                    archived_at=time.time(),
                ))
                sess.delete(row)
            return len(archive)
    except Exception as e:  # DB 不可用 → 内存裁剪结果仍有效
        logger.warning("编辑历史归档失败：%s", e)
        return 0


def list_history(user: str, limit: int = 50) -> list[dict]:
    """列举本人编辑历史（最新在前）；limit 截断（≤200）。"""
    items = _HISTORY.get(user, [])
    return list(reversed(items[-limit:]))


def result_owner(result_id: str) -> str | None:
    """返回某结果图的 owner（撤销重做时校验归属，防 IDOR）。"""
    return owner_of(f"res:{result_id}")


# ---------- 服务端权威图层文档（layer-document） ----------
def _base_layers() -> list[dict]:
    return [{"id": "base", "visible": True, "locked": False, "opacity": 1.0}]


def _iterate_layer_documents(user: str):
    """枚举用户所有图层文档（测试/审计用）。"""
    m = _models()
    with _db.session_scope() as s:
        rows = s.query(m.LayerDocument).filter(m.LayerDocument.user == user).all()
        for row in rows:
            yield _doc_from_row(row)


def _doc_from_row(row) -> dict:
    return {
        "image_id": row.image_id,
        "revision": row.revision,
        "history_seq": row.history_seq,
        "layers": json.loads(row.layers_json),
    }


def get_layer_document(user: str, image_id: str) -> dict:
    """读图层文档；不存在则创建默认文档（base 图层，revision=0）。"""
    m = _models()
    with _db.session_scope() as s:
        row = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).first()
        if row is None:
            s.add(m.LayerDocument(
                user=user, image_id=image_id, revision=0, history_seq=0,
                layers_json=json.dumps(_base_layers()),
            ))
            s.add(m.LayerSnapshot(
                user=user, image_id=image_id, seq=0, result_id=None,
                layers_json=json.dumps(_base_layers()),
            ))
            return {"image_id": image_id, "revision": 0, "history_seq": 0,
                    "layers": _base_layers()}
        return _doc_from_row(row)


def update_layer_document(user: str, image_id: str, layers: list[dict],
                          expected_revision: int | None = None) -> dict:
    """写图层文档；revision 单调 +1，expected_revision 不匹配抛 ValueError（409）。"""
    m = _models()
    with _db.session_scope() as s:
        row = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).with_for_update().first()
        if row is None:
            doc = get_layer_document(user, image_id)
            row = s.query(m.LayerDocument).filter(
                m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
            ).first()
            current_rev = doc["revision"]
        else:
            current_rev = row.revision
        if expected_revision is not None and expected_revision != current_rev:
            raise ValueError(f"revision 冲突：expected={expected_revision}, current={current_rev}")
        row.layers_json = json.dumps(layers, ensure_ascii=False)
        row.revision = current_rev + 1
        s.flush()
        out = _doc_from_row(row)
    return out


def snapshot_layers(user: str, image_id: str, result_id: str | None,
                    layers: list[dict], expected_revision: int | None = None) -> dict:
    """工具产出后拍快照：截断 redo 分支（seq > 当前），history_seq +1。"""
    m = _models()
    with _db.session_scope() as s:
        doc = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).with_for_update().first()
        if doc is None:
            raise ValueError("图层文档不存在")
        if expected_revision is not None and expected_revision != doc.revision:
            raise ValueError(f"revision 冲突：expected={expected_revision}, current={doc.revision}")
        if not layers:  # 未提交 layers 时从服务端权威文档派生（只追加结果层）
            layers = json.loads(doc.layers_json)
            if result_id and result_id not in [x["id"] for x in layers]:
                layers.append({"id": result_id, "visible": True, "locked": False, "opacity": 1.0})
        next_seq = doc.history_seq + 1
        s.query(m.LayerSnapshot).filter(
            m.LayerSnapshot.user == user, m.LayerSnapshot.image_id == image_id,
            m.LayerSnapshot.seq >= next_seq,
        ).delete(synchronize_session=False)
        s.add(m.LayerSnapshot(
            user=user, image_id=image_id, seq=next_seq, result_id=result_id,
            layers_json=json.dumps(layers, ensure_ascii=False),
        ))
        # 快照上限：每人每图最多 200 份，旧的先删（防 A04 无限膨胀）
        old_seqs = [r[0] for r in s.query(m.LayerSnapshot.seq).filter(
            m.LayerSnapshot.user == user, m.LayerSnapshot.image_id == image_id,
        ).order_by(m.LayerSnapshot.seq.desc()).offset(200).all()]
        if old_seqs:
            s.query(m.LayerSnapshot).filter(
                m.LayerSnapshot.user == user, m.LayerSnapshot.image_id == image_id,
                m.LayerSnapshot.seq.in_(old_seqs),
            ).delete(synchronize_session=False)
        doc.history_seq = next_seq
        doc.layers_json = json.dumps(layers, ensure_ascii=False)
        doc.revision += 1
        s.flush()
        out = {"image_id": image_id, "revision": doc.revision,
               "history_seq": next_seq, "layers": layers}
    return out


def _jump_history(user: str, image_id: str, delta: int) -> dict:
    m = _models()
    with _db.session_scope() as s:
        doc = s.query(m.LayerDocument).filter(
            m.LayerDocument.user == user, m.LayerDocument.image_id == image_id,
        ).with_for_update().first()
        if doc is None:
            raise ValueError("图层文档不存在")
        target = doc.history_seq + delta
        if target < 0:
            return _doc_from_row(doc)
        snap = s.query(m.LayerSnapshot).filter(
            m.LayerSnapshot.user == user, m.LayerSnapshot.image_id == image_id,
            m.LayerSnapshot.seq == target,
        ).first()
        if snap is None:
            return _doc_from_row(doc)
        doc.history_seq = target
        doc.layers_json = snap.layers_json
        doc.revision += 1
        s.flush()
        return _doc_from_row(doc)


def undo_layers(user: str, image_id: str) -> dict:
    return _jump_history(user, image_id, -1)


def redo_layers(user: str, image_id: str) -> dict:
    return _jump_history(user, image_id, 1)


def assert_image_owner(user: str, image_id: str) -> None:
    """图层文档归属校验：无 owner 记录视为不存在（fail-closed）。"""
    if owner_of(image_id) != user:
        raise KeyError(image_id)


_load_state_from_db()  # 导入即回放持久化状态（等价进程冷启动）
