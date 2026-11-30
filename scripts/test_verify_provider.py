"""verify_provider.py 的回归测试。"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from verify_provider import main, read_env, status  # noqa: E402


def test_read_env_ignores_comments_and_blank_lines(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("# comment\nFORCE_MOCK=true\n\nFLUX_API_KEY=secret\n", encoding="utf-8")
    assert read_env(env_file) == {"FORCE_MOCK": "true", "FLUX_API_KEY": "secret"}


def test_status_is_masked_and_not_live_without_keys(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("FORCE_MOCK=true\nFLUX_API_KEY=\n", encoding="utf-8")
    info = status(read_env(env_file))
    assert "secret" not in str(info)
    assert info["force_mock"] is True
    assert info["keys_present"] == {"flux": False, "dashscope": False}
    assert info["live_ready"] is False


def test_status_live_ready(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("FORCE_MOCK=false\nDASHSCOPE_API_KEY=dummy\n", encoding="utf-8")
    assert status(read_env(env_file))["live_ready"] is True


def test_main_live_without_keys_exits_nonzero(tmp_path: Path, monkeypatch, capsys) -> None:
    """@b1：缺 Key 时 --live 退出非 0，且不得输出密钥。"""
    env_file = tmp_path / ".env"
    env_file.write_text("FORCE_MOCK=true\nFLUX_API_KEY=\n", encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["verify_provider.py", "--env", str(env_file), "--live"])
    assert main() == 2
    out = capsys.readouterr().out
    assert '"live_ready": false' in out
    assert "NOT READY" in out
