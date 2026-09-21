"""ORM 模型（M0 占位：project / edit_task）。生产会补账号、用量、计费。"""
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
