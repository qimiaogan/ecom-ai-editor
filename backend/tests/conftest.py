"""pytest 夹具：mock 模式 + TestClient + 测试账号 token。

测试库改为**每次全量运行独立的临时 SQLite**：以前固定用 `./test_ecom.db`，
配额/历史行会跨运行累积（`hist_*` 用户跑到 quota_daily 上限后 `_run` 变 429，
历史断言随机失败）。独立临时库保证每次运行从零开始，跑完即删。
"""
import os
import shutil
import tempfile
from pathlib import Path

_TEST_DB_DIR = Path(tempfile.mkdtemp(prefix="retouch_pytest_"))

os.environ["FORCE_MOCK"] = "true"
os.environ["ALLOW_REGISTRATION"] = "true"  # 注册默认关闭；测试显式开启
os.environ["REGISTRATION_RATE_LIMIT"] = "1000"  # 全量测试不受限流干扰；专项用例单独 monkeypatch
# 强制覆盖（不用 setdefault）：外部 shell 里残留的 DATABASE_URL 不得污染测试
os.environ["DATABASE_URL"] = f"sqlite:///{(_TEST_DB_DIR / 'test_ecom.db').as_posix()}"

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import create_app


def _dispose_engines() -> None:
    """释放所有 SQLAlchemy engine 池里的 SQLite 句柄（含被 URL 切换遗弃的旧 engine）。"""
    import gc

    from sqlalchemy.engine import Engine

    for obj in gc.get_objects():
        if isinstance(obj, Engine):
            try:
                obj.dispose()
            except Exception:  # pragma: no cover - 清理失败不掩盖测试结果
                pass


def pytest_sessionfinish(session, exitstatus):  # noqa: ARG001
    """会话结束清理临时测试库目录（Windows 下句柄未释放会删不掉，重试几次）。"""
    import time

    for _ in range(3):
        _dispose_engines()
        shutil.rmtree(_TEST_DB_DIR, ignore_errors=True)
        if not _TEST_DB_DIR.exists():
            break
        time.sleep(0.1)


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
