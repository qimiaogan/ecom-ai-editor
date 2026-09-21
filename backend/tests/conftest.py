"""pytest 夹具：mock 模式 + TestClient + 测试账号 token。"""
import os

os.environ.setdefault("FORCE_MOCK", "true")
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_ecom.db")

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import create_app


@pytest.fixture
def client():
    app = create_app()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth_headers():
    token = create_access_token("demo")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def sample_image_bytes():
    from PIL import Image

    img = Image.new("RGB", (200, 160), (120, 80, 40))
    import io

    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()
