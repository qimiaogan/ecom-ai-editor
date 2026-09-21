"""Agent 编排层（自研）。

职责：把一句自然语言意图 → 有序工具调用序列 → 逐步执行并产出进度事件。
规划器先用规则实现（可离线、可复现、零成本），预留接 LLM 的 `plan_by_llm` 接口。
执行层统一委托工具注册表，不重复实现任何编辑逻辑。
"""
from __future__ import annotations

import re
import uuid
from dataclasses import dataclass, field
from typing import Callable

from PIL import Image

from app.tools import get_tool

ProgressFn = Callable[[str, str], None] | None


@dataclass
class Step:
    tool: str
    params: dict = field(default_factory=dict)


@dataclass
class PipelineResult:
    image: Image.Image | None = None
    steps: list[Step] = field(default_factory=list)
    events: list[tuple[str, str]] = field(default_factory=list)
    task_id: str = field(default_factory=lambda: uuid.uuid4().hex)


# ───────────────────────── 规划 ─────────────────────────
_RULES: list[tuple[str, str, dict]] = [
    (r"换背景|背景换|替换背景|白底图|场景图", "background_replace", {}),
    (r"去(掉|除)?杂物|消除|去掉.*东西|水印", "erase", {}),
    (r"改(成)?.*色|换色|多色|变.*色", "recolor", {}),
    (r"抠图|透明底|去底|白底", "matting", {}),
    (r"调色|亮一点|暗一点|对比|饱和度|色温|偏暖|偏冷", "adjust", {}),
]

_RATIO_RULES = [
    (r"主图|方图|1:1", "1:1"),
    (r"详情|4:5", "4:5"),
    (r"竖版|9:16|短视频|直播", "9:16"),
]


def plan(intent: str, overrides: dict | None = None) -> list[Step]:
    """按意图规划工具序列（规则实现，稳定可复现）。"""
    steps: list[Step] = []
    for pattern, tool, extra in _RULES:
        if re.search(pattern, intent):
            steps.append(Step(tool=tool, params=dict(extra)))
    if not steps:
        steps.append(Step(tool="background_replace", params={}))

    # 提取投放比例 → 追加交付步骤
    ratios = [r for pat, r in _RATIO_RULES if re.search(pat, intent)]
    for r in ratios:
        steps.append(Step(tool="deliver", params={"ratio": r}))

    if steps and steps[0].tool in ("background_replace", "erase", "recolor"):
        steps[0].params.setdefault("prompt", intent)

    if overrides:
        for s in steps:
            s.params.update(overrides)
    return steps


def plan_by_llm(intent: str) -> list[Step]:
    """预留：接入 LLM 做更自由的规划（当前未启用，避免无 Key 时不可用）。"""
    raise NotImplementedError("LLM 规划未启用")


# ───────────────────────── 执行 ─────────────────────────
def run(
    image: Image.Image,
    intent: str | None = None,
    steps: list[Step] | None = None,
    overrides: dict | None = None,
    on_progress: ProgressFn = None,
) -> PipelineResult:
    steps = steps or plan(intent or "", overrides)
    res = PipelineResult(steps=steps)
    cur = image

    def emit(step: str, msg: str):
        res.events.append((step, msg))
        if on_progress:
            on_progress(step, msg)

    for i, s in enumerate(steps, 1):
        spec = get_tool(s.tool)
        emit("run", f"[{i}/{len(steps)}] 执行 {spec.label}")
        out = spec.handler(cur, s.params)
        cur = out.image
        emit("done", f"{spec.label} 完成 {out.meta}")

    res.image = cur
    return res
