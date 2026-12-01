"""09 @s1–@s3：AI 局部替换工具 + 像素评测框架。"""
from __future__ import annotations

from PIL import Image

from app.tools import get_tool


def _img() -> Image.Image:
    im = Image.new("RGB", (80, 80), (240, 240, 240))
    for x in range(20, 60):
        for y in range(20, 60):
            im.putpixel((x, y), (30, 90, 160))
    return im


def test_s1_replace_region_registered_with_prompt_and_mask() -> None:
    spec = get_tool("replace_region")
    assert spec.category == "region"
    names = {p.name for p in spec.params}
    assert {"prompt", "strength"} <= names
    assert any(p.name == "strokes" for p in spec.params)  # 与现有工具统一命名


def test_s2_replace_region_only_changes_mask_area() -> None:
    """局部替换只改选区；外部像素原样保留。"""
    spec = get_tool("replace_region")
    result = spec.handler(_img(), {
        "prompt": "换成原木材质桌面，保留原图光照",
        "rect": [20, 20, 60, 60],
        "strength": 0.8,
    })
    out = result.image
    assert out.size == (80, 80)
    assert out.getpixel((5, 5)) == (240, 240, 240)  # mask 外不变
    assert out.getpixel((40, 40)) != (30, 90, 160)  # mask 内已替换
    assert result.meta["coverage"] > 0


def test_s4_eval_dataset_is_not_degenerate() -> None:
    from app.eval import run_dataset

    results = run_dataset()
    assert results and all(r["pass"] for r in results)
    assert any(r["size"] == [64, 64] for r in results)
    # 数据集不是全白空图：主体像素占一定比例，才有回归信号
    from PIL import Image

    im = Image.open("app/eval/dataset/white-bg-actual.png").convert("RGB")
    dark = sum(1 for px in im.getdata() if px[0] < 100)
    assert 1000 < dark < 3000


def test_s3_pixel_eval_metrics() -> None:
    """评测框架：相同图像 psnr=inf/mae=0，iou=1；不同图像有区分度。"""
    from app.eval.runner import evaluate_case

    same = evaluate_case(_img(), _img())
    assert same["mae"] == 0 and same["alpha_iou"] == 1
    assert same["psnr"] is None or same["psnr"] > 40
    other = Image.new("RGB", (80, 80), (0, 0, 0))
    diff = evaluate_case(_img(), other)
    assert diff["mae"] > 0 and diff["alpha_iou"] < 1
