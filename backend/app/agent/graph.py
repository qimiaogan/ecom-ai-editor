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
    depends_on: list[int] = field(default_factory=list)  # 前序步骤下标（0-based）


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


# ───────────────────────── 校验（plan → verify） ─────────────────────────
_MAX_STEPS = 8
_TYPES = {
    "str": str,
    "int": int,
    "float": (int, float),
    "bool": bool,
    "enum": str,
    "strokes": list,
    "ratios": list,
    "color": str,
}


def verify_plan(steps: list[Step], confirmed: bool = False) -> bool:
    """执行前校验：工具/参数/依赖/环/步数；多步需 confirmed=True。"""
    if not steps:
        raise ValueError("空计划")
    if len(steps) > _MAX_STEPS:
        raise ValueError(f"步数超限（最多 {_MAX_STEPS} 步）")

    specs = []
    for i, s in enumerate(steps):
        try:
            spec = get_tool(s.tool)
        except KeyError:
            raise ValueError(f"未知工具：{s.tool}")
        specs.append(spec)
        by_name = {p.name: p for p in getattr(spec, "params", [])}
        for key, value in s.params.items():
            param = by_name.get(key)
            if param is None or param.type not in _TYPES:
                continue  # 工具未声明的扩展参数由 handler 自行处理
            expected = _TYPES[param.type]
            if not isinstance(value, expected) or (param.type != "float" and isinstance(value, bool)):
                raise ValueError(f"参数 {key} 类型错误，应为 {param.type}")
            if param.type == "enum" and value not in param.options:
                raise ValueError(f"参数 {key} 取值不在白名单内")
        for param in getattr(spec, "params", []):
            if param.required and param.name not in s.params \
                    and (param.default is None or param.default == ""):
                raise ValueError(f"缺少必填参数：{param.name}")
        for dep in s.depends_on:
            if not 0 <= dep < len(steps) or dep >= i:
                raise ValueError("依赖必须指向已执行的前序步骤")

    # 环检测（依赖图本应无环，防御任意构造的 Step）
    visiting: set[int] = set()
    visited: set[int] = set()

    def dfs(i: int) -> None:
        if i in visiting:
            raise ValueError("依赖存在环")
        if i in visited:
            return
        visiting.add(i)
        for dep in steps[i].depends_on:
            dfs(dep)
        visiting.remove(i)
        visited.add(i)

    for i in range(len(steps)):
        dfs(i)
    if len(steps) > 1 and not confirmed:
        raise ValueError("多步计划需用户确认后才能执行")
    return True


# ───────────────────────── 执行 ─────────────────────────
def run(
    image: Image.Image,
    intent: str | None = None,
    steps: list[Step] | None = None,
    overrides: dict | None = None,
    on_progress: ProgressFn = None,
    confirmed: bool | None = None,
) -> PipelineResult:
    explicit = steps is not None and len(steps) > 0
    steps = steps or plan(intent or "", overrides)
    # 规则 planner 产出的计划视为已确认；显式 steps 多步必须 confirmed=True
    verified = not explicit if confirmed is None else confirmed
    verify_plan(steps, confirmed=verified)
    res = PipelineResult(steps=steps)
    cur = image

    def emit(step: str, msg: str):
        res.events.append((step, msg))
        if on_progress:
            on_progress(step, msg)

    for i, s in enumerate(steps, 1):
        spec = get_tool(s.tool)
        emit("run", f"[{i}/{len(steps)}] 执行 {getattr(spec, 'label', s.tool)}")
        out = spec.handler(cur, s.params)
        cur = out.image
        emit("done", f"{getattr(spec, 'label', s.tool)} 完成 {out.meta}")

    res.image = cur
    return res
