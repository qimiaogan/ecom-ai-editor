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


class RegistrationWindow(Base):
    """原子限流桶：唯一键 (ip, bucket) + 条件 upsert，多 worker 并发不绕过。"""

    __tablename__ = "registration_windows"

    ip = Column(String(64), primary_key=True)
    bucket = Column(Integer, primary_key=True, index=True)
    attempts = Column(Integer, nullable=False, default=0)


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
    pages_json = Column(Text, nullable=True)  # 新真图层格式；旧数据读取时迁移


class LayerSnapshot(Base):
    """图层文档快照（按 history_seq 索引，redo 分支截断）。"""

    __tablename__ = "layer_snapshot"

    user = Column(String(64), primary_key=True)
    image_id = Column(String(64), primary_key=True)
    seq = Column(Integer, primary_key=True)
    result_id = Column(String(64), nullable=True)
    layers_json = Column(Text, nullable=False)


class Template(Base):
    """页面模板：pages_json 预置多个独立图层（image/text/shape）。

    元数据列供模板中心的筛选维度使用（分类/行业/节日/促销/风格/颜色/版式/尺寸/封面）。
    """

    __tablename__ = "template"

    id = Column(String(64), primary_key=True)
    owner = Column(String(64), nullable=False, index=True)  # system 或用户
    name = Column(String(128), nullable=False)
    pages_json = Column(Text, nullable=False)
    created_at = Column(Float, nullable=False)
    category = Column(String(64), nullable=True)
    industry = Column(String(64), nullable=True)
    festival = Column(String(64), nullable=True)
    promotion = Column(String(64), nullable=True)
    style = Column(String(64), nullable=True)
    color = Column(String(32), nullable=True)
    layout = Column(String(32), nullable=True)
    ratio = Column(String(16), nullable=True)
    cover = Column(String(256), nullable=True)
    source_url = Column(String(512), nullable=True)
    source = Column(String(32), nullable=True)


class AssetMeta(Base):
    """背景素材元信息（校准用 filename / content_type）+ 归属。"""

    __tablename__ = "asset_meta"

    asset_id = Column(String(64), primary_key=True)
    filename = Column(String(255), nullable=True)
    content_type = Column(String(64), nullable=True)
    owner = Column(String(64), nullable=False, index=True)


# ---- CMS 素材后台（docs/specs/cms-admin）----

class Campaign(Base):
    """营销活动：按 start_at/end_at 自动上下架。"""

    __tablename__ = "campaigns"

    id = Column(String(36), primary_key=True)
    title = Column(String(64), nullable=False)
    subtitle = Column(String(128), nullable=False, default="")
    cover_asset_id = Column(String(64), nullable=False)
    category = Column(String(32), nullable=False, default="活动运营")
    status = Column(String(16), nullable=False, default="draft", index=True)
    start_at = Column(Float, nullable=False)
    end_at = Column(Float, nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    created_by = Column(String(64), nullable=False)
    created_at = Column(Float, nullable=False)
    updated_at = Column(Float, nullable=False)


class Material(Base):
    """效果图素材：首页网格由本表发布态驱动。"""

    __tablename__ = "materials"

    id = Column(String(36), primary_key=True)
    title = Column(String(128), nullable=False)
    category = Column(String(32), nullable=False, index=True)
    prompt = Column(Text, nullable=False)
    ratio = Column(String(16), nullable=False, default="1:1")
    tag = Column(String(32), nullable=False, default="")
    cover_asset_id = Column(String(64), nullable=False)
    thumb_asset_id = Column(String(64), nullable=False)
    status = Column(String(16), nullable=False, default="draft", index=True)
    sort_order = Column(Integer, nullable=False, default=0)
    created_by = Column(String(64), nullable=False)
    created_at = Column(Float, nullable=False)
    updated_at = Column(Float, nullable=False)


class AdminAudit(Base):
    """后台操作审计：detail 为字段级 JSON diff，只记变化字段。"""

    __tablename__ = "admin_audit"

    id = Column(Integer, primary_key=True, autoincrement=True)
    actor = Column(String(64), nullable=False, index=True)
    action = Column(String(32), nullable=False)
    target_type = Column(String(32), nullable=False)
    target_id = Column(String(36), nullable=False, index=True)
    detail = Column(Text, nullable=False, default="{}")
    ts = Column(Float, nullable=False)


# ---- 素材中心（docs/specs/library-and-tools）----

class UserAsset(Base):
    """我的空间：用户使用过的素材（上传/套模板/生成结果）。"""

    __tablename__ = "user_asset"

    id = Column(String(36), primary_key=True)
    owner = Column(String(64), nullable=False, index=True)
    name = Column(String(128), nullable=False)
    category = Column(String(32), nullable=False, default="")
    source = Column(String(16), nullable=False)  # upload / template / result
    ref_asset_id = Column(String(64), nullable=False, default="")
    deleted_at = Column(Float, nullable=True, index=True)
    created_at = Column(Float, nullable=False)


class Favorite(Base):
    """收藏夹：指向后台素材或自己空间的资产，不复制素材本体。"""

    __tablename__ = "favorite"

    owner = Column(String(64), primary_key=True)
    target_type = Column(String(16), primary_key=True)  # material / asset
    target_id = Column(String(36), primary_key=True)
    created_at = Column(Float, nullable=False)


class RecycleBin(Base):
    """回收站：软删记录，original_payload 存恢复所需元信息。"""

    __tablename__ = "recycle_bin"

    id = Column(String(36), primary_key=True)
    owner = Column(String(64), nullable=False, index=True)
    target_type = Column(String(16), nullable=False)  # asset / favorite
    target_id = Column(String(36), nullable=False, index=True)
    deleted_at = Column(Float, nullable=False)
    original_payload = Column(Text, nullable=False, default="{}")
