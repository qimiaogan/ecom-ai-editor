"""依赖漏洞扫描入口：npm audit（生产依赖）+ pip-audit（可用时）。

用法：
    python scripts/dependency_scan.py            # 扫描并打印结果
    python scripts/dependency_scan.py --help     # 查看帮助

退出码：0=无漏洞或未安装扫描器（打印 SKIP），1=发现漏洞，2=扫描器报错。
pip-audit 未安装时不臆断 CVE 结果，明确打印 SKIP（CI 可据需要强制安装）。
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _run(cmd: list[str], cwd: Path) -> int:
    print(f"[scan] {' '.join(cmd)} (cwd={cwd.name})", flush=True)
    result = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, check=False)
    if result.stdout:
        print(result.stdout[-4000:])
    if result.stderr:
        print(result.stderr[-2000:], file=sys.stderr)
    return result.returncode


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--skip-npm", action="store_true", help="跳过 npm audit")
    ap.add_argument("--skip-pip", action="store_true", help="跳过 pip-audit")
    args = ap.parse_args(argv)

    codes: list[int] = []
    npm = shutil.which("npm")
    if not args.skip_npm and (ROOT / "frontend/package.json").exists() and npm:
        cmd = [npm, "audit", "--omit=dev", "--registry=https://registry.npmjs.org"]
        codes.append(_run(cmd, ROOT / "frontend"))
    else:
        print("[scan] SKIP npm audit")

    if not args.skip_pip and shutil.which("pip-audit"):
        codes.append(_run(["pip-audit", "-r", "backend/requirements.txt"], ROOT))
    else:
        print("[scan] SKIP pip-audit（未安装或显式跳过）")
    return max(codes, default=0)


if __name__ == "__main__":
    sys.exit(main())
