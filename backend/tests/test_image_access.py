"""我的空间深链：按 id 取回本人原图，未登录/他人均拒绝。"""
from fastapi.testclient import TestClient

from app.core.security import create_access_token


def test_get_image_requires_owner_auth(
    client: TestClient, auth_headers: dict[str, str], sample_image_bytes: bytes,
) -> None:
    up = client.post(
        "/api/images/upload",
        files={"file": ("space.png", sample_image_bytes, "image/png")},
        headers=auth_headers,
    )
    assert up.status_code == 200, up.text
    image_id = up.json()["image_id"]

    ok = client.get(f"/api/images/{image_id}", headers=auth_headers)
    assert ok.status_code == 200 and ok.content == sample_image_bytes

    assert client.get(f"/api/images/{image_id}").status_code == 401
    other = client.get(
        f"/api/images/{image_id}",
        headers={"Authorization": f"Bearer {create_access_token('bob')}"},
    )
    assert other.status_code == 404
