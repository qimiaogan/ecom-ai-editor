"""Deterministic pixel metrics for edit regressions (docs/specs/eval)."""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image


def _alpha(img: Image.Image) -> np.ndarray:
    """主体前景判定：非白且非透明的区域近似 alpha mask。"""
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba)
    non_white = (arr[..., :3].min(axis=2) < 240)
    return (non_white & (arr[..., 3] >= 128)).astype(np.uint8)


def evaluate_case(actual: Image.Image, expected: Image.Image) -> dict:
    """计算 alpha_iou / mae / psnr / size；完全一致时 iou=1、mae=0。"""
    a = np.asarray(actual.convert("RGB")).astype(np.float64)
    e = np.asarray(expected.convert("RGB")).astype(np.float64)
    if a.shape != e.shape:
        return {
            "alpha_iou": 0.0, "mae": 1.0, "psnr": None,
            "size_match": False, "size": [a.shape[1], a.shape[0]],
        }
    mse = float(np.mean((a - e) ** 2))
    psnr = None if mse == 0 else 10 * math.log10(255.0 ** 2 / mse)
    am, em = _alpha(actual), _alpha(expected)
    inter = int(np.logical_and(am, em).sum())
    union = int(np.logical_or(am, em).sum())
    return {
        "alpha_iou": round(inter / union, 4) if union else 1.0,
        "mae": round(float(np.mean(np.abs(a - e)) / 255.0), 4),
        "psnr": None if psnr is None else round(psnr, 2),
        "size_match": True,
        "size": [a.shape[1], a.shape[0]],
    }


def run_case(case: dict, base_dir: Path | None = None) -> dict:
    """执行一个 case：expected 与 actual 图片路径（相对 base_dir）。"""
    base = base_dir or Path(__file__).parent / "dataset"
    act = Image.open(base / case["actual"]).convert("RGB")
    exp = Image.open(base / case["expected"]).convert("RGB")
    metrics = evaluate_case(act, exp)
    thresholds = case.get("thresholds", {})
    passed = all(metrics.get(k, 0) >= v for k, v in thresholds.items() if k != "mae") \
        and all(metrics.get(k, 1) <= v for k, v in thresholds.items() if k == "mae")
    return {"id": case["id"], **metrics, "pass": passed}


def run_dataset(path: Path | None = None) -> list[dict]:
    p = path or Path(__file__).parent / "dataset" / "cases.json"
    cases = json.loads(p.read_text(encoding="utf-8"))["cases"]
    return [run_case(c, p.parent) for c in cases]
