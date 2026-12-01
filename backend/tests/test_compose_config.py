"""compose 门禁：生产必填配置缺失时 compose config 必须失败（不打印密钥）。"""
from __future__ import annotations

import os
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _config(env: dict[str, str]) -> subprocess.CompletedProcess:
    clean = {k: v for k, v in os.environ.items() if k not in {
        "SECRET_KEY", "CORS_ORIGINS", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY",
    }}
    return subprocess.run(
        ["docker", "compose", "config", "--quiet"],
        cwd=ROOT, env={**clean, **env}, capture_output=True, text=True, check=False,
    )


@pytest.mark.skipif(subprocess.run(["docker", "--version"], capture_output=True).returncode != 0,
                    reason="docker 不可用")
def test_compose_requires_production_secrets() -> None:
    base = {"SECRET_KEY": "unit-test-secret-1234567890", "CORS_ORIGINS": "http://127.0.0.1:5173"}
    assert _config(base).returncode != 0  # 缺 MinIO 凭证
    ok = _config({**base, "MINIO_ACCESS_KEY": "a", "MINIO_SECRET_KEY": "b"})
    assert ok.returncode == 0
    # 私有化默认离线可用：不得在首次请求时下载 rembg 模型
    rendered = subprocess.run(
        ["docker", "compose", "config"],
        cwd=ROOT,
        env={**os.environ, **base, "MINIO_ACCESS_KEY": "a", "MINIO_SECRET_KEY": "b"},
        capture_output=True, text=True, check=False,
    ).stdout
    assert "MATTING_PROVIDER: corner" in rendered
