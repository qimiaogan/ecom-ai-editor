"""素材中心：我的空间 / 收藏夹 / 回收站。契约 docs/specs/library-and-tools/contract.md。"""
from __future__ import annotations

import json
import re
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.core import db
from app.core.security import get_current_user

router = APIRouter(prefix="/api/library", tags=["library"])

_SOURCES = {"upload", "template", "result"}
_TARGET_TYPES = {"material", "asset", "template"}
_KEY_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _object_key(source: str, ref: str) -> str | None:
    """按 source 还原 store 内部 key；template 引用公开素材，不属于用户对象，返回 None。"""
    if source == "upload" and _KEY_ID.fullmatch(ref):
        return ref
    if source == "result" and _KEY_ID.fullmatch(ref):
        return f"res:{ref}"
    return None


class AssetIn(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    category: str = Field(default="", max_length=32)
    source: str
    ref_asset_id: str = Field(default="", max_length=64)

    @field_validator("source")
    @classmethod
    def _source(cls, v: str) -> str:
        if v not in _SOURCES:
            raise ValueError("source 非法")
        return v


class FavoriteIn(BaseModel):
    target_type: str
    target_id: str = Field(min_length=1, max_length=36)

    @field_validator("target_type")
    @classmethod
    def _tt(cls, v: str) -> str:
        if v not in _TARGET_TYPES:
            raise ValueError("target_type 非法")
        return v


def _owned_asset(s, asset_id: str, owner: str):
    from app.models import UserAsset

    row = s.query(UserAsset).filter(UserAsset.id == asset_id, UserAsset.owner == owner).first()
    if not row or row.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资产不存在")
    return row


# ---- 我的空间 ----

@router.get("/assets")
def list_assets(owner: str = Depends(get_current_user)) -> dict:
    from app.models import UserAsset

    with db.session_scope() as s:
        rows = (s.query(UserAsset)
                .filter(UserAsset.owner == owner, UserAsset.deleted_at.is_(None))
                .order_by(UserAsset.created_at.desc()).all())
        return {"items": [{
            "id": r.id, "name": r.name, "category": r.category, "source": r.source,
            "ref_asset_id": r.ref_asset_id, "created_at": r.created_at,
        } for r in rows]}


@router.post("/assets")
def create_asset(body: AssetIn, owner: str = Depends(get_current_user)) -> dict:
    from app.models import UserAsset

    from app.core import store

    key = _object_key(body.source, body.ref_asset_id)
    if body.source in ("upload", "result"):
        if key is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "素材编号非法")
        if not store.owner_allowed(store.owner_of(key), owner):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "无权登记该素材")
    elif body.source == "template" and body.ref_asset_id and not _KEY_ID.fullmatch(body.ref_asset_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "素材编号非法")
    item_id = str(uuid.uuid4())
    with db.session_scope() as s:
        s.add(UserAsset(id=item_id, owner=owner, name=body.name, category=body.category,
                        source=body.source, ref_asset_id=body.ref_asset_id,
                        deleted_at=None, created_at=time.time()))
    return {"id": item_id}


@router.delete("/assets/{item_id}")
def delete_asset(item_id: str, owner: str = Depends(get_current_user)) -> dict:
    """软删资产：连同其收藏一起写回收站，恢复时一并复原。"""
    from app.models import Favorite, RecycleBin, UserAsset

    with db.session_scope() as s:
        row = _owned_asset(s, item_id, owner)
        fav = s.query(Favorite).filter(Favorite.owner == owner,
                                       Favorite.target_type == "asset",
                                       Favorite.target_id == item_id).first()
        rid = str(uuid.uuid4())
        payload = {
            "asset": {"id": row.id, "name": row.name, "category": row.category,
                      "source": row.source, "ref_asset_id": row.ref_asset_id,
                      "created_at": row.created_at},
            "favorite": {"target_type": "asset", "target_id": item_id} if fav else None,
        }
        s.add(RecycleBin(id=rid, owner=owner, target_type="asset", target_id=item_id,
                         deleted_at=time.time(), original_payload=json.dumps(payload, ensure_ascii=False)))
        if fav:
            s.delete(fav)
        row.deleted_at = time.time()
        return {"id": rid}


# ---- 收藏夹 ----

@router.get("/favorites")
def list_favorites(owner: str = Depends(get_current_user)) -> dict:
    from app.models import Favorite, Material, UserAsset

    with db.session_scope() as s:
        rows = s.query(Favorite).filter(Favorite.owner == owner).order_by(Favorite.created_at.desc()).all()
        items: list[dict[str, Any]] = []
        for r in rows:
            item: dict[str, Any] = {"target_type": r.target_type, "target_id": r.target_id,
                                    "created_at": r.created_at, "title": "", "thumb": ""}
            if r.target_type == "asset":
                a = s.query(UserAsset).filter(UserAsset.id == r.target_id,
                                              UserAsset.owner == owner,
                                              UserAsset.deleted_at.is_(None)).first()
                if a:
                    item["title"] = a.name
                    item["thumb"] = f"/api/images/{a.ref_asset_id}" if a.ref_asset_id else ""
            elif r.target_type == "template":
                from app.core import true_layers
                tpl = next((t for t in true_layers.list_templates(owner)
                            if t.get("id") == r.target_id), None)
                item["title"] = (tpl.get("name") if tpl else None) or "系统模板"
                item["thumb"] = (tpl.get("cover") or "") if tpl else ""
                items.append(item)
            else:
                m = s.query(Material).filter(Material.id == r.target_id,
                                             Material.status == "published").first()
                if m:
                    item["title"] = m.title
                    item["thumb"] = f"/api/cms/assets/{m.thumb_asset_id}"
            if item["title"] and r.target_type != "template":
                items.append(item)
            # template 分支已 append（未知 id 也要显示兜底项）
        return {"items": items}


@router.post("/favorites")
def add_favorite(body: FavoriteIn, owner: str = Depends(get_current_user)) -> dict:
    from app.models import Favorite, Material, UserAsset

    with db.session_scope() as s:
        if body.target_type == "asset":
            _owned_asset(s, body.target_id, owner)
        elif body.target_type == "material":
            m = s.query(Material).filter(Material.id == body.target_id,
                                         Material.status == "published").first()
            if not m:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "素材不存在")
        else:  # template：系统公开模板，按 id 格式校验即可
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", body.target_id):
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "模板 id 非法")
        exists = s.query(Favorite).filter(Favorite.owner == owner,
                                          Favorite.target_type == body.target_type,
                                          Favorite.target_id == body.target_id).first()
        if not exists:
            s.add(Favorite(owner=owner, target_type=body.target_type,
                           target_id=body.target_id, created_at=time.time()))
        return {"ok": True}


@router.delete("/favorites/{target_type}/{target_id}")
def remove_favorite(target_type: str, target_id: str,
                    owner: str = Depends(get_current_user)) -> dict:
    from app.models import Favorite

    if target_type not in _TARGET_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "target_type 非法")
    with db.session_scope() as s:
        row = s.query(Favorite).filter(Favorite.owner == owner,
                                       Favorite.target_type == target_type,
                                       Favorite.target_id == target_id).first()
        if not row:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "收藏不存在")
        s.delete(row)
        return {"ok": True}


# ---- 回收站 ----

@router.get("/recycle")
def list_recycle(owner: str = Depends(get_current_user)) -> dict:
    from app.models import RecycleBin

    with db.session_scope() as s:
        rows = (s.query(RecycleBin).filter(RecycleBin.owner == owner)
                .order_by(RecycleBin.deleted_at.desc()).all())
        return {"items": [{
            "id": r.id, "target_type": r.target_type, "target_id": r.target_id,
            "deleted_at": r.deleted_at,
            "name": json.loads(r.original_payload).get("asset", {}).get("name", ""),
        } for r in rows]}


@router.post("/recycle/{item_id}/restore")
def restore(item_id: str, owner: str = Depends(get_current_user)) -> dict:
    from app.models import Favorite, RecycleBin, UserAsset

    with db.session_scope() as s:
        row = s.query(RecycleBin).filter(RecycleBin.id == item_id, RecycleBin.owner == owner).first()
        if not row:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "回收站记录不存在")
        payload = json.loads(row.original_payload)
        asset = payload.get("asset")
        if row.target_type == "asset" and asset:
            a = s.query(UserAsset).filter(UserAsset.id == asset["id"], UserAsset.owner == owner).first()
            if a:
                a.deleted_at = None  # 恢复原位
            fav = payload.get("favorite")
            if fav:
                exists = s.query(Favorite).filter(Favorite.owner == owner,
                                                  Favorite.target_type == fav["target_type"],
                                                  Favorite.target_id == fav["target_id"]).first()
                if not exists:
                    s.add(Favorite(owner=owner, target_type=fav["target_type"],
                                   target_id=fav["target_id"], created_at=time.time()))
        s.delete(row)
        return {"ok": True}


@router.delete("/recycle/{item_id}")
def permanent_delete(item_id: str, owner: str = Depends(get_current_user)) -> dict:
    """永久删除：按 owner 真删自有 MinIO 对象 + 清残留行（不可恢复）。"""
    from app.core import store
    from app.models import Favorite, RecycleBin, UserAsset

    with db.session_scope() as s:
        row = s.query(RecycleBin).filter(RecycleBin.id == item_id, RecycleBin.owner == owner).first()
        if not row:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "回收站记录不存在")
        payload = json.loads(row.original_payload)
        asset = payload.get("asset") or {}
        key = _object_key(asset.get("source") or "upload", asset.get("ref_asset_id") or "")
        if key is not None and not store.owner_allowed(store.owner_of(key), owner):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "无权删除该素材对象")
        # owner 校验通过后由 store 统一做 key 映射 / 内存清理 / MinIO 删除；
        # 对象不存在（历史脏数据）不阻塞 DB 行清理。
        if key is not None:
            store.delete_object(key, owner)
        a = s.query(UserAsset).filter(UserAsset.id == asset.get("id"), UserAsset.owner == owner).first()
        if a:
            s.delete(a)
        s.query(Favorite).filter(Favorite.owner == owner, Favorite.target_type == "asset",
                                 Favorite.target_id == asset.get("id")).delete(synchronize_session=False)
        s.delete(row)
        return {"ok": True}
