"""安全回归：导出端点必须做 owner 鉴权（A01 IDOR）。"""
from __future__ import annotations

from io import BytesIO

from PIL import Image

from app.core.security import create_access_token
from app.core.store import put_image


def _hdr(user: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user)}"}


def test_export_endpoints_reject_other_owner(client, sample_image_bytes: bytes) -> None:
    result_id = "authz-result-1"
    put_image(f"res:{result_id}", Image.open(BytesIO(sample_image_bytes)), owner="alice")

    for path in (f"/api/export/{result_id}", f"/api/export/{result_id}/raw"):
        r = client.get(path, headers=_hdr("bob"))
        assert r.status_code == 404, f"{path} 未拦截越权访问"

    assert client.get(f"/api/export/{result_id}", headers=_hdr("alice")).status_code == 200
