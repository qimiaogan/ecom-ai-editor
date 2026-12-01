"""A04 滥用边界：文生图尺寸必须受限，避免单次请求耗尽内存。"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token


def test_b1_huge_dimensions_rejected() -> None:
    from app.tools.builtin import _text_to_image

    with pytest.raises(ValueError, match="尺寸"):
        _text_to_image(None, {"width": 100000, "height": 100000})


def test_b2_api_returns_400(client: TestClient) -> None:
    r = client.post("/api/tools/text_to_image/run",
                    json={"params": {"prompt": "白底商品图", "width": 5000, "height": 5000}},
                    headers={"Authorization": f"Bearer {create_access_token('gen_limit')}"})
    assert r.status_code == 400
