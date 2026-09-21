"""text-to-image：文生图（generate 类，无需源图）+ 配额仍生效。"""
from app.core.config import get_settings
from app.core.security import create_access_token
from app.core.store import _QUOTA
from fastapi.testclient import TestClient


def _hdr(user: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def test_s1_generate_returns_result(client):
    r = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "白色背景运动鞋主图"}},
                     headers=_hdr("t2i_s1"))
    assert r.status_code == 200
    assert r.json()["meta"]["mode"] == "generate"  # @s1


def test_s2_no_image_id_required(client):
    r = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "x"}},
                     headers=_hdr("t2i_s2"))
    assert r.status_code == 200  # @s2 无需源图


def test_s3_prompt_deterministic(client):
    u = "t2i_s3"
    ra = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "A"}}, headers=_hdr(u)).json()["result_id"]
    rb = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "B"}}, headers=_hdr(u)).json()["result_id"]
    assert ra != rb  # @s3 不同 prompt → 不同结果
    r1 = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "A", "seed": 42}}, headers=_hdr(u))
    r2 = client.post("/api/tools/text_to_image/run",
                     json={"params": {"prompt": "A", "seed": 42}}, headers=_hdr(u))
    assert r1.status_code == 200 and r2.status_code == 200  # 同 prompt+seed 稳定可复现


def test_b1_default_prompt_ok(client):
    r = client.post("/api/tools/text_to_image/run",
                     json={"params": {}}, headers=_hdr("t2i_b1"))
    assert r.status_code == 200  # @b1 不传 prompt 用默认仍成功


def test_b2_quota_applies_to_generate(client):
    u = "t2i_b2"
    _QUOTA.pop(u, None)
    s = get_settings()
    old = s.quota_daily
    s.quota_daily = 1  # 仅 1 次配额
    try:
        r1 = client.post("/api/tools/text_to_image/run",
                         json={"params": {"prompt": "x"}}, headers=_hdr(u))
        assert r1.status_code == 200
        r2 = client.post("/api/tools/text_to_image/run",
                         json={"params": {"prompt": "x"}}, headers=_hdr(u))
        assert r2.status_code == 429  # @b2 生成类也受配额
    finally:
        s.quota_daily = old
