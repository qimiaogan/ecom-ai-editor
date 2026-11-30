"""检查真实模型 provider 的就绪状态（脱敏）；不联网、不打印密钥。

用法：python scripts/verify_provider.py [--env PATH] [--live]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

DEFAULT_ENV = Path(__file__).resolve().parents[1] / "backend" / ".env"


def read_env(path: Path = DEFAULT_ENV) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip()
    return out


def status(env: dict[str, str]) -> dict[str, object]:
    force_mock = env.get("FORCE_MOCK", "true").lower() in {"1", "true", "yes"}
    keys = {
        "flux": bool(env.get("FLUX_API_KEY")),
        "dashscope": bool(env.get("DASHSCOPE_API_KEY")),
    }
    return {
        "force_mock": force_mock,
        "keys_present": keys,
        "live_ready": (not force_mock) and any(keys.values()),
        "next_steps": [
            "FORCE_MOCK=false 并设置 Key 后重启后端",
            "pytest backend/tests/test_provider_flux.py 验证边界",
            "实跑：POST /api/tools/background_replace/run 与 text_to_image（按供应商计费）",
        ],
    }


def main() -> int:
    p = argparse.ArgumentParser(description="Real-provider readiness check (no secrets printed)")
    p.add_argument("--env", type=Path, default=DEFAULT_ENV, help="path to backend .env")
    p.add_argument("--live", action="store_true", help="require live-ready config; never calls APIs itself")
    args = p.parse_args()
    info = status(read_env(args.env))
    print(json.dumps(info, ensure_ascii=False, indent=2))
    if args.live and not info["live_ready"]:
        print("NOT READY: 缺 Key 或 FORCE_MOCK=true，未发起任何网络调用", flush=True)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
