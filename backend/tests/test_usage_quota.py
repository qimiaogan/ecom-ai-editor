"""usage-quota：per-user 日配额 + 超额 429 + 跨日重置 + 批量按张消耗。"""
import io

from app.core.config import get_settings
from app.core.security import create_access_token
from app.core.store import consume_quota, remaining_quota, _QUOTA
from fastapi.testclient import TestClient

from PIL import Image


def _hdr(user: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def _upload(client: TestClient, user: str = "demo") -> str:
    img = Image.new("RGB", (120, 90), (10, 20, 30))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/images/upload", files={"file": ("a.png", buf, "image/png")},
                    headers=_hdr(user))
    return r.json()["image_id"]


def test_s1_new_user_full_quota():
    u = "quota_s1"
    _QUOTA.pop(u, None)
    assert remaining_quota(u) == get_settings().quota_daily  # @s1


def test_s2_consume_one():
    u = "quota_s2"
    _QUOTA.pop(u, None)
    before = remaining_quota(u)
    assert consume_quota(u, 1) is True
    assert remaining_quota(u) == before - 1  # @s2


def test_s4_cross_day_reset():
    u = "quota_s4"
    _QUOTA[u] = {"date": "2000-01-01", "count": 999}  # 旧日期，应重置
    assert remaining_quota(u) == get_settings().quota_daily  # @s4 重置满额


def test_b2_zero_quota_config_blocks_first():
    u = "quota_b2"
    _QUOTA.pop(u, None)
    s = get_settings()
    old = s.quota_daily
    s.quota_daily = 0  # 配置边界：免费层配额=0
    try:
        assert remaining_quota(u) == 0
        assert consume_quota(u, 1) is False  # @b2 首调即不可
    finally:
        s.quota_daily = old


def test_s3_over_quota_returns_429(client):
    u = "quota_s3"
    _QUOTA.pop(u, None)
    s = get_settings()
    old = s.quota_daily
    s.quota_daily = 1  # 只给 1 次，制造超额
    try:
        iid = _upload(client, u)
        r1 = client.post("/api/tools/adjust/run",
                         json={"image_id": iid, "params": {"brightness": 1.1}},
                         headers=_hdr(u))
        assert r1.status_code == 200  # 第 1 次成功
        r2 = client.post("/api/tools/adjust/run",
                         json={"image_id": iid, "params": {"brightness": 1.1}},
                         headers=_hdr(u))
        assert r2.status_code == 429  # @s3 第 2 次超额
        assert "配额" in r2.json()["detail"]
    finally:
        s.quota_daily = old


def test_b1_batch_consumes_n(client):
    u = "quota_b1"
    _QUOTA.pop(u, None)
    iid = _upload(client, u)
    before = remaining_quota(u)
    r = client.post("/api/batches",
                    json={"image_ids": [iid, iid, iid, iid, iid], "tool": "adjust",
                          "params": {"brightness": 1.1}},
                    headers=_hdr(u))
    assert r.status_code == 200
    assert remaining_quota(u) == before - 5  # @b1 批量按张消耗
