"""安全加固回归（HANDOFF ⑥ 三个 moderate 待办的修复验证）。

M1 资源所有权（A01）：跨用户不可加载 / 下载（IDOR 防护）
M2 错误回显脱敏：502 / 404 不泄露内部细节
M3 批量上限 + ZIP 体积上限（A04 滥用）
"""
import io
from dataclasses import replace

import pytest
from PIL import Image

from app.core.config import get_settings
from app.core.security import create_access_token
from app.core.store import _OWNERS
from app.tools import REGISTRY


def _attacker_headers():
    return {"Authorization": f"Bearer {create_access_token('attacker')}"}


def _img():
    return Image.new("RGB", (120, 120), (10, 20, 30))


def _upload(client, headers, img):
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return client.post(
        "/api/images/upload",
        files={"file": ("a.png", buf.getvalue(), "image/png")},
        headers=headers,
    ).json()["image_id"]


@pytest.fixture(autouse=True)
def _reset_owners():
    _OWNERS.clear()
    yield
    _OWNERS.clear()


# ───────────── M1 资源所有权（A01） ─────────────
def test_m1_owner_can_run_tool(client, auth_headers):
    iid = _upload(client, auth_headers, _img())
    r = client.post(
        "/api/tools/recolor/run",
        json={"image_id": iid, "params": {"target_color": "#00AA00"}},
        headers=auth_headers,
    )
    assert r.status_code == 200


def test_m1_other_user_cannot_run_tool(client, auth_headers):
    iid = _upload(client, auth_headers, _img())
    r = client.post(
        "/api/tools/recolor/run",
        json={"image_id": iid, "params": {}},
        headers=_attacker_headers(),
    )
    assert r.status_code == 404
    # 不泄露资源 id 或对方身份
    assert iid not in r.text and "attacker" not in r.text


def test_m1_other_user_cannot_batch_or_download(client, auth_headers):
    iid = _upload(client, auth_headers, _img())
    # 跨用户批量应被拒
    rb = client.post(
        "/api/batches",
        json={"image_ids": [iid], "tool": "background_replace", "params": {"prompt": "白"}},
        headers=_attacker_headers(),
    )
    assert rb.status_code == 404
    # demo 批量拿到 zip 后，attacker 下载应被拒
    ok = client.post(
        "/api/batches",
        json={"image_ids": [iid], "tool": "background_replace", "params": {"prompt": "白"}},
        headers=auth_headers,
    )
    assert ok.status_code == 200
    zip_id = ok.json()["zip_id"]
    rd = client.get(f"/api/batches/{zip_id}/download", headers=_attacker_headers())
    assert rd.status_code == 404


# ───────────── M2 错误回显脱敏 ─────────────
def test_m2_tool_failure_does_not_leak(client, auth_headers, monkeypatch):
    orig = REGISTRY["background_replace"]

    def boom(img, params):
        raise RuntimeError("INTERNAL_SECRET_TRACEBACK_DETAIL")

    monkeypatch.setitem(REGISTRY, "background_replace", replace(orig, handler=boom))
    iid = _upload(client, auth_headers, _img())
    r = client.post(
        "/api/edit/background-replace",
        json={"image_id": iid, "prompt": "x"},
        headers=auth_headers,
    )
    assert r.status_code == 502
    assert "INTERNAL_SECRET_TRACEBACK_DETAIL" not in r.text
    assert r.json()["detail"] == "工具执行失败，请稍后重试"


def test_m2_missing_image_generic_404(client, auth_headers):
    r = client.post(
        "/api/tools/matting/run",
        json={"image_id": "ghost", "params": {}},
        headers=auth_headers,
    )
    assert r.status_code == 404
    assert "ghost" not in r.text


# ───────────── M3 批量 / ZIP 体积上限（A04） ─────────────
def test_m3_empty_batch_rejected(client, auth_headers):
    r = client.post(
        "/api/batches",
        json={"image_ids": [], "tool": "background_replace", "params": {}},
        headers=auth_headers,
    )
    assert r.status_code == 400


def test_m3_batch_over_limit(client, auth_headers, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_batch", 2)
    ids = [_upload(client, auth_headers, _img()) for _ in range(3)]
    r = client.post(
        "/api/batches",
        json={"image_ids": ids, "tool": "background_replace", "params": {"prompt": "白"}},
        headers=auth_headers,
    )
    assert r.status_code == 400
    assert "上限" in r.json()["detail"]


def test_m3_zip_size_cap(client, auth_headers, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_zip_bytes", 1)
    iid = _upload(client, auth_headers, _img())
    r = client.post(
        "/api/batches",
        json={"image_ids": [iid], "tool": "background_replace", "params": {"prompt": "白"}},
        headers=auth_headers,
    )
    assert r.status_code == 413
