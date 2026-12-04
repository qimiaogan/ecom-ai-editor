"""ORM 模型：项目/任务 + 持久化状态（owner / quota / asset_meta / edit_history）。"""
from __future__ import annotations

from sqlalchemy import Column, DateTime, Float, Integer, String, Text, func

from app.core.db import Base


class Project(Base):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True)
    owner = Column(String(64), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class EditTask(Base):
    __tablename__ = "edit_tasks"

    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), nullable=False, index=True)
    kind = Column(String(32), nullable=False)  # background-replace / recolor / remove
    status = Column(String(16), nullable=False, default="pending")
    # pending | queued | running | done | failed
    prompt = Column(Text, nullable=True)
    result_url = Column(String(512), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    """注册用户（用户名唯一；密码仅存 bcrypt hash，绝不存明文）。"""

    __tablename__ = "users"

    username = Column(String(64), primary_key=True)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(Float, nullable=False)


class RegistrationAttempt(Base):
    """注册限流记录：DB 事实源，多 worker 共享（不用进程内字典）。"""

    __tablename__ = "registration_attempts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ip = Column(String(64), nullable=False, index=True)
    created_at = Column(Float, nullable=False, index=True)


class ResourceOwner(Base):
    """资源归属：store.owner_of 的持久源（IDOR 校验基础）。"""

    __tablename__ = "resource_owner"

    key = Column(String(512), primary_key=True)
    owner = Column(String(64), nullable=False, index=True)


class QuotaUsage(Base):
    """按用户按日的配额计数；daily_limit 记录写入时的上限，配置变更即重置。"""

    __tablename__ = "quota_usage"

    user = Column(String(64), primary_key=True)
    day = Column(String(10), primary_key=True, index=True)
    count = Column(Integer, nullable=False, default=0)
    daily_limit = Column(Integer, nullable=False, default=0)


class EditHistory(Base):
    """编辑历史（审计 + 撤销重做基线）：按写入顺序追加，重启后回放。"""

    __tablename__ = "edit_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user = Column(String(64), nullable=False, index=True)
    ts = Column(Float, nullable=False)
    tool = Column(String(64), nullable=False)
    image_id = Column(String(64), nullable=False)
    result_id = Column(String(64), nullable=False, index=True)
    meta = Column(Text, nullable=True)  # JSON 字符串


class UserPlan(Base):
    """服务端订阅状态：plan 变更时 version +1，旧 JWT 立即失效。"""

    __tablename__ = "user_plan"

    user = Column(String(64), primary_key=True)
    plan = Column(String(32), nullable=False)
    version = Column(Integer, nullable=False, default=0)
    updated_at = Column(Float, nullable=False)


class BillingAudit(Base):
    """套餐变更审计日志。"""

    __tablename__ = "billing_audit"

    id = Column(Integer, primary_key=True, autoincrement=True)
    actor = Column(String(64), nullable=False)
    target_user = Column(String(64), nullable=False)
    from_plan = Column(String(32), nullable=False)
    to_plan = Column(String(32), nullable=False)
    ts = Column(Float, nullable=False)


class EditHistoryArchive(Base):
    """超保留期/超条数的编辑历史（审计可查，不进撤销重做回放）。"""

    __tablename__ = "edit_history_archive"

    id = Column(Integer, primary_key=True)
    user = Column(String(64), nullable=False, index=True)
    ts = Column(Float, nullable=False)
    tool = Column(String(64), nullable=False)
    image_id = Column(String(64), nullable=False)
    result_id = Column(String(64), nullable=False)
    meta = Column(Text, nullable=True)
    archived_at = Column(Float, nullable=False)


class LayerDocument(Base):
    """服务端权威图层文档：revision 单调增；快照用于 undo/redo。"""

    __tablename__ = "layer_document"

    user = Column(String(64), primary_key=True)
    image_id = Column(String(64), primary_key=True)
    revision = Column(Integer, nullable=False, default=0)
    history_seq = Column(Integer, nullable=False, default=0)
    layers_json = Column(Text, nullable=False)


class LayerSnapshot(Base):
    """图层文档快照（按 history_seq 索引，redo 分支截断）。"""

    __tablename__ = "layer_snapshot"

    user = Column(String(64), primary_key=True)
    image_id = Column(String(64), primary_key=True)
    seq = Column(Integer, primary_key=True)
    result_id = Column(String(64), nullable=True)
    layers_json = Column(Text, nullable=False)


class AssetMeta(Base):
    """背景素材元信息（校准用 filename / content_type）+ 归属。"""

    __tablename__ = "asset_meta"

    asset_id = Column(String(64), primary_key=True)
    filename = Column(String(255), nullable=True)
    content_type = Column(String(64), nullable=True)
    owner = Column(String(64), nullable=False, index=True)
