"""dependency_scan 的离线测试：不联网，仅验证入口参数与 SKIP 语义。"""
from __future__ import annotations

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("dependency_scan", ROOT / "scripts/dependency_scan.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def test_skip_both_returns_zero() -> None:
    assert mod.main(["--skip-npm", "--skip-pip"]) == 0


def test_help_exits_zero(capsys) -> None:
    import pytest

    with pytest.raises(SystemExit) as ei:
        mod.main(["--help"])
    assert ei.value.code == 0
    assert "pip-audit" in capsys.readouterr().out
