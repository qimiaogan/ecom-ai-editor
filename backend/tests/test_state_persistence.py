"""pg-state-persistence：进程内存状态落到 PostgreSQL（测试用临时 SQLite 模拟）。

所有用例只依赖临时 SQLite + 内存 MinIO 降级：不连真实 PG / Redis / MinIO。
「重启」通过 importlib.reload(store) 清空模块级内存缓存来模拟。
"""
from __future__ import annotations

import importlib
import io
import os
from datetime import date

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import text

from app.core import db, store
from app.core.config import get_settings
from app.core.security import create_access_token

_OLD_DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./ecom.db")


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (40, 30), (10, 20, 30)).save(buf, "PNG")
    return buf.getvalue()


def _hdr(user: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload(client: TestClient, user: str) -> str:
    r = client.post("/api/images/upload", files={"file": ("s.png", _png(), "image/png")},
                    headers=_hdr(user))
    assert r.status_code == 200, r.text
    return r.json()["image_id"]


@pytest.fixture
def pg_store(tmp_path, monkeypatch, request):
    """切到临时 SQLite 并重新导入 store（清空内存 = 模拟进程重启）。"""
    url = f"sqlite:///{tmp_path / 'state.sqlite3'}"
    db._get_engine().dispose()  # 切库前释放常规测试库句柄
    monkeypatch.setenv("DATABASE_URL", url)
    get_settings.cache_clear()
    db.init_db()
    fresh = importlib.reload(store)

    def _restore() -> None:
        # 换 URL 前先释放旧 engine，否则旧 SQLite 文件句柄悬挂（Windows 下删不掉临时库）
        db._get_engine().dispose()
        # 先恢复 URL 再清配置缓存，最后把 store 内存镜像切回常规测试库，避免污染后续模块
        os.environ["DATABASE_URL"] = _OLD_DATABASE_URL
        get_settings.cache_clear()
        db.init_db()
        restored = importlib.reload(store)
        # reload 会按当时的 quota_daily 回放历史行；清空镜像，让后续既有用例从 0 起算
        restored._QUOTA.clear()
        restored._QUOTA_FRESH.clear()
        restored._HISTORY.clear()

    request.addfinalizer(_restore)
    return fresh


# ---------- @s1 owner 跨重启 ----------
def test_s1_owner_survives_restart(pg_store):
    key = "img:state-s1"
    pg_store.put_bytes(key, _png(), owner="alice")
    assert pg_store.owner_of(key) == "alice"

    restarted = importlib.reload(store)
    assert restarted.owner_of(key) == "alice"  # @s1 内存已清空，只能来自 DB
    with db.session_scope() as s:
        persisted = s.execute(text("SELECT owner FROM resource_owner WHERE key = :k"),
                              {"k": key}).scalar()
    assert persisted == "alice"


# ---------- @s2 配额跨会话保留 + 跨日重置 ----------
def test_s2_quota_survives_session_and_resets_next_day(pg_store, monkeypatch):
    monkeypatch.setattr(get_settings(), "quota_daily", 3)
    user = "u_state_s2"
    assert pg_store.consume_quota(user, 2) is True
    assert pg_store.remaining_quota(user) == 1

    restarted = importlib.reload(store)
    assert restarted.remaining_quota(user) == 1  # @s2 跨会话保留

    with db.session_scope() as s:
        s.execute(text("UPDATE quota_usage SET day = :d WHERE user = :u"),
                  {"d": "2000-01-01", "u": user})
    restarted_again = importlib.reload(store)
    assert restarted_again.remaining_quota(user) == 3  # @s2 跨日重置


# ---------- @s3 素材元信息持久化 ----------
def test_s3_asset_meta_survives_restart(pg_store):
    aid = "asset-state-s3"
    pg_store.put_asset(aid, _png(), "bob", {"filename": "p.png", "content_type": "image/png"})

    restarted = importlib.reload(store)
    assert restarted.asset_owner(aid) == "bob"
    with db.session_scope() as s:
        row = s.execute(text("SELECT filename, content_type, owner FROM asset_meta "
                             "WHERE asset_id = :a"), {"a": aid}).one()
    assert tuple(row) == ("p.png", "image/png", "bob")  # @s3

    # 字节本身不在 DB；回填内存缓存后 list_assets 必须带出持久化的元信息
    restarted._MEM[restarted._BG_PREFIX + aid] = _png()
    items = restarted.list_assets("bob")
    assert any(i["asset_id"] == aid and i["filename"] == "p.png"
               and i["content_type"] == "image/png" for i in items)


# ---------- @s4 越权统一 404 语义不变 ----------
def test_s4_cross_user_404_semantics_unchanged(pg_store, client):
    aid = "asset-state-s4"
    pg_store.put_asset(aid, _png(), "alice", {"filename": "a.png", "content_type": "image/png"})
    restarted = importlib.reload(store)
    # 字节回填，确保 404 来自 owner 校验而不是「素材不存在」
    restarted._MEM[restarted._BG_PREFIX + aid] = _png()
    assert restarted.owner_of("bg-asset:" + aid) == "alice"
    assert restarted.asset_owner(aid) == "alice"
    assert restarted.owner_of("bg-asset:missing") is None
    assert restarted.delete_asset(aid, "bob") is False
    assert restarted.asset_owner(aid) == "alice"  # 越权删除不得改变归属

    iid = _upload(client, "alice")
    body = {"image_id": iid, "params": {"bg_asset_id": aid}}
    ok = client.post("/api/tools/background_replace/run", json=body, headers=_hdr("alice"))
    assert ok.status_code == 200, ok.text
    bad = client.post("/api/tools/background_replace/run", json=body, headers=_hdr("bob"))
    assert bad.status_code == 404  # @s4 与「不存在」统一，防 IDOR 探测


# ---------- @b1 批量 429 语义不变 ----------
def test_b1_batch_429_semantics_unchanged(pg_store, client, monkeypatch):
    monkeypatch.setattr(get_settings(), "quota_daily", 2)
    user = "u_state_b1"
    iid = _upload(client, user)
    payload = {"image_ids": [iid, iid], "tool": "adjust",
               "params": {"brightness": 1.1}}
    r1 = client.post("/api/batches", json=payload, headers=_hdr(user))
    assert r1.status_code == 200, r1.text
    r2 = client.post("/api/batches", json={**payload, "image_ids": [iid]}, headers=_hdr(user))
    assert r2.status_code == 429  # @b1
    assert "配额" in r2.json()["detail"]
    assert importlib.reload(store).remaining_quota(user) == 0  # 超额状态也落库


# ---------- @s5 编辑历史跨重启 ----------
def test_s5_history_survives_restart(pg_store):
    """编辑历史写穿 DB：重启（内存清空）后仍能列出，且顺序为最新在前。"""
    user = "u_state_s5"
    pg_store.log_edit(user, "background_replace", "img-s5", "res-s5", {"prompt": "纯白背景"})
    pg_store.log_edit(user, "adjust", "img-s5", "res-s5-2", {"brightness": 1.1})

    restarted = importlib.reload(store)
    items = restarted.list_history(user)
    assert [i["tool"] for i in items] == ["adjust", "background_replace"]
    assert items[0]["meta"] == {"brightness": 1.1}
    assert items[1]["image_id"] == "img-s5" and items[1]["result_id"] == "res-s5"

    with db.session_scope() as s:
        rows = s.execute(text("SELECT user, tool, result_id FROM edit_history ORDER BY id")).all()
    assert [r[0] for r in rows] == [user, user]  # 确实落库（不只是内存）
    assert [r[1] for r in rows] == ["background_replace", "adjust"]


# ---------- @s6 编辑历史保留策略（TTL + 条数上限 + 归档） ----------
def test_s6_history_retention_archives_old_rows(pg_store, monkeypatch) -> None:
    """@s6：超出保留天数/条数的历史行移到归档表，活跃表与内存镜像只留有效条目。"""
    s = get_settings()
    monkeypatch.setattr(s, "history_retention_days", 1)
    monkeypatch.setattr(s, "history_max_per_user", 3)
    user = "u_state_s6"
    store._HISTORY.pop(user, None)
    now = 1_800_000_000.0

    class _Clock:
        @staticmethod
        def time():
            return now

    monkeypatch.setattr(store, "time", _Clock)
    for i in range(5):
        store.log_edit(user, "background_replace", f"img-{i}", f"res-{i}", {"i": i})
    # 再插入一条 10 天前的历史，应被 TTL 规则归档
    with db.session_scope() as sess:
        sess.add(store._models().EditHistory(
            user=user, ts=now - 10 * 86400, tool="adjust",
            image_id="old", result_id="old-res", meta="{}",
        ))

    store.prune_history(user)
    with db.session_scope() as sess:
        active = sess.query(store._models().EditHistory).filter_by(user=user).count()
        archived = sess.query(store._models().EditHistoryArchive).filter_by(user=user).count()
    assert active <= 3
    assert archived >= 3  # 2 条超限 + 1 条过期（至少）
    assert len(store.list_history(user, limit=200)) <= 3


def test_s7_archived_rows_not_replayed(pg_store, monkeypatch) -> None:
    """@s7：重启回放只读活跃表，归档行不得回到撤销重做历史。"""
    monkeypatch.setattr(get_settings(), "history_max_per_user", 2)
    user = "u_state_s7"
    store._HISTORY.pop(user, None)
    for i in range(4):
        store.log_edit(user, "adjust", f"i{i}", f"r{i}", {"i": i})
    store.prune_history(user)
    restarted = importlib.reload(store)
    assert len(restarted.list_history(user, limit=200)) <= 2


# ---------- @b2 DB 不可用时降级内存 ----------
def test_b2_db_unavailable_falls_back_to_memory(pg_store, monkeypatch):
    def _boom():
        raise RuntimeError("db down")

    monkeypatch.setattr(db, "session_scope", _boom)
    pg_store.put_bytes("img:state-nodb", _png(), owner="carol")
    assert pg_store.owner_of("img:state-nodb") == "carol"
    assert pg_store.consume_quota("u_state_nodb", 1) is True
    assert pg_store.remaining_quota("u_state_nodb") == get_settings().quota_daily - 1


# ---------- @b3 配额不超发 ----------
def test_b3_no_overissue_on_contended_quota(pg_store, monkeypatch):
    monkeypatch.setattr(get_settings(), "quota_daily", 1)
    user = "u_state_b3"
    results = [pg_store.consume_quota(user, 1) for _ in range(3)]
    assert results == [True, False, False]  # @b3 后续争用不得超发
    with db.session_scope() as s:
        count = s.execute(text("SELECT count FROM quota_usage WHERE user = :u AND day = :d"),
                          {"u": user, "d": date.today().isoformat()}).scalar()
    assert count == 1


def test_b3_concurrent_consume_uses_row_lock(pg_store, monkeypatch):
    """真并发争用 + 行锁静态守卫：删掉 with_for_update 必须失败。"""
    import inspect
    import threading

    from app import models as m

    assert "with_for_update" in inspect.getsource(store._consume_quota_in_db)
    monkeypatch.setattr(get_settings(), "quota_daily", 1)
    user = "u_state_b3_threads"
    with db.session_scope() as s:
        s.query(m.QuotaUsage).filter(m.QuotaUsage.user == user).delete()

    barrier = threading.Barrier(8)
    results: list[bool] = []

    def worker() -> None:
        barrier.wait()
        results.append(store.consume_quota(user, 1))

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len(results) == 8
    assert sum(results) == 1, "并发争用下不得超发"
    with db.session_scope() as s:
        count = s.execute(text("SELECT count FROM quota_usage WHERE user = :u AND day = :d"),
                          {"u": user, "d": date.today().isoformat()}).scalar()
    assert count == 1
