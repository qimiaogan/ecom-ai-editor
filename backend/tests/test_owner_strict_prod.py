"""任务 88：生产强制 owner 严格模式 + 历史归属回填（TDD 红灯在先）。"""
from __future__ import annotations

import importlib
import os
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import HTTPException
from sqlalchemy import text

from app import models
from app.api import routes_tools
from app.core import db, store
from app.core.config import Settings, get_settings

_PROD_KW = dict(
    app_env="prod", secret_key="prod-secret-1234567890",
    minio_access_key="prod-key", minio_secret_key="prod-secret",
    cors_origins="https://shop.example.com",
)


def test_prod_forces_owner_strict_even_when_env_false() -> None:
    """生产构造配置时，即便显式 OWNER_STRICT=false 也必须强制 true。"""
    s = Settings(**_PROD_KW, owner_strict=False)
    assert s.owner_strict is True


def test_dev_keeps_owner_strict_opt_in() -> None:
    assert Settings(app_env="dev", owner_strict=False).owner_strict is False


def test_runtime_prod_denies_unowned_asset(monkeypatch) -> None:
    """运行时切到 prod 也必须拒绝无归属素材（防 monkeypatch/热配置绕过）。"""
    settings = get_settings()
    monkeypatch.setattr(settings, "app_env", "prod")
    monkeypatch.setattr(settings, "owner_strict", False)
    assert store.owner_allowed(None, "alice") is False


def test_unowned_bg_asset_denied_in_prod(monkeypatch) -> None:
    """_check_bg_asset 曾直接放行 asset_owner=None，生产严格模式须 404。"""
    monkeypatch.setattr(get_settings(), "app_env", "prod")
    monkeypatch.setattr(get_settings(), "owner_strict", False)
    monkeypatch.setattr(routes_tools, "asset_owner", lambda aid: None)
    monkeypatch.setattr(routes_tools, "get_asset_image", lambda aid: object())
    with pytest.raises(HTTPException) as ei:
        routes_tools._check_bg_asset({"bg_asset_id": "legacy-bg"}, "alice")
    assert ei.value.status_code == 404


@pytest.fixture
def legacy_db(tmp_path, monkeypatch, request):
    """临时 SQLite：造历史行（无 resource_owner），并 reload store 清空内存镜像。"""
    from app import models  # noqa: F401 注册表

    old_url = os.environ.get("DATABASE_URL", "sqlite:///./ecom.db")
    url = f"sqlite:///{tmp_path / 'legacy.sqlite3'}"
    db._get_engine().dispose()
    monkeypatch.setenv("DATABASE_URL", url)
    get_settings.cache_clear()
    db.Base.metadata.create_all(db._get_engine())  # 只建表：回填由测试显式调用，避免 init_db 提前消耗标记
    fresh = importlib.reload(store)

    with db.session_scope() as s:
        s.add(models.EditHistory(user="alice", ts=1.0, tool="background_replace",
                                 image_id="img-legacy", result_id="res-legacy", meta=None))
        s.add(models.LayerDocument(user="alice", image_id="img-layer", revision=0,
                                   history_seq=0, layers_json="[]", pages_json=None))
        s.add(models.EditHistoryArchive(user="bob", ts=1.0, tool="recolor",
                                        image_id="img-archived", result_id="res-archived",
                                        meta=None, archived_at=2.0))
        s.add(models.LayerSnapshot(user="bob", image_id="img-snapshot", seq=0,
                                   result_id=None, layers_json="[]"))
        s.add(models.AssetMeta(asset_id="bg-legacy", filename="x.png",
                               content_type="image/png", owner="alice"))

    def _restore():
        db._get_engine().dispose()
        os.environ["DATABASE_URL"] = old_url
        get_settings.cache_clear()
        db.init_db()
        importlib.reload(store)

    request.addfinalizer(_restore)
    return fresh


def test_backfill_fills_legacy_owners_from_authoritative_tables(legacy_db) -> None:
    legacy_db.backfill_legacy_owners()
    assert legacy_db.owner_of("img-legacy") == "alice"
    assert legacy_db.owner_of("res:res-legacy") == "alice"
    assert legacy_db.owner_of("img-layer") == "alice"
    assert legacy_db.owner_of("img-archived") == "bob"
    assert legacy_db.owner_of("res:res-archived") == "bob"
    assert legacy_db.owner_of("img-snapshot") == "bob"
    assert legacy_db.asset_owner("bg-legacy") == "alice"
    with db.session_scope() as s:
        keys = {r[0] for r in s.execute(text("SELECT key FROM resource_owner"))}
    assert {"img-legacy", "res:res-legacy", "img-layer", "bg-asset:bg-legacy",
            "img-archived", "res:res-archived", "img-snapshot"} <= keys


def test_backfill_is_idempotent_and_never_overwrites(legacy_db) -> None:
    legacy_db._OWNERS["img-legacy"] = "bob"
    legacy_db.backfill_legacy_owners()
    legacy_db.backfill_legacy_owners()
    assert legacy_db.owner_of("img-legacy") == "bob"
    with db.session_scope() as s:
        row = s.execute(text("SELECT owner FROM resource_owner WHERE key='img-legacy'")).fetchone()
    assert row is not None and row[0] == "bob"


def test_backfill_is_concurrency_safe(legacy_db) -> None:
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: legacy_db.backfill_legacy_owners(), range(4)))
    assert legacy_db.owner_of("img-legacy") == "alice"
    with db.session_scope() as s:
        n = s.execute(text("SELECT COUNT(*) FROM resource_owner WHERE key='img-legacy'")).scalar()
    assert n == 1


def test_backfill_runs_once_per_database(legacy_db) -> None:
    """B2/B4：完成标记存在后不再扫描权威表——后插的新历史行不会被回填。"""
    assert legacy_db.backfill_legacy_owners() > 0
    with db.session_scope() as s:
        s.add(models.EditHistory(user="carol", ts=2.0, tool="recolor",
                                 image_id="img-after-migration", result_id="res-after-migration",
                                 meta=None))
    legacy_db._OWNERS.clear()
    assert legacy_db.backfill_legacy_owners() == 0
    assert legacy_db.owner_of("img-after-migration") is None  # 真 bite：删 marker 早退则此行被回填
    assert legacy_db.owner_of("img-legacy") == "alice"  # 跳过分支仍重灌已完成归属（多 worker 一致）
