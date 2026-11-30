"""ORM 模型：项目/任务 + 持久化状态（owner / quota / asset_meta）。"""
from __future__ import annotations

from sqlalchemy import Column, DateTime, Integer, String, Text, func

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


class AssetMeta(Base):
    """背景素材元信息（校准用 filename / content_type）+ 归属。"""

    __tablename__ = "asset_meta"

    asset_id = Column(String(64), primary_key=True)
    filename = Column(String(255), nullable=True)
    content_type = Column(String(64), nullable=True)
    owner = Column(String(64), nullable=False, index=True)
