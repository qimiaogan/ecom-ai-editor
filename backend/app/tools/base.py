"""工具注册表（自研实现）。

设计要点
- 一处定义 ToolSpec，同时服务三处：API 参数校验、Agent 可调用清单、前端自动生成表单。
- 新增能力 = 注册一个 ToolSpec，不改动调度层与路由层（开闭原则）。
- 每个工具是纯函数式的「图进图出」，不持有状态，便于测试与并发。
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable

from PIL import Image


@dataclass
class ToolParam:
    name: str
    type: str = "str"            # str | int | float | bool | enum | strokes | ratios
    required: bool = False
    default: Any = None
    description: str = ""
    options: list[str] = field(default_factory=list)


@dataclass
class ToolResult:
    image: Image.Image
    meta: dict[str, Any] = field(default_factory=dict)
    # 多输出工具（如 layer_split 的主体层/背景层）：键 → 附加图，路由层持久化并回传 id。
    assets: dict[str, Image.Image] = field(default_factory=dict)


@dataclass
class ToolSpec:
    name: str
    label: str
    description: str
    handler: Callable[[Image.Image, dict[str, Any]], ToolResult]
    params: list[ToolParam] = field(default_factory=list)
    queued: bool = True          # 是否耗时（需入队列 + SSE 进度）
    category: str = "retouch"    # retouch | region | generate | deliver | batch
    cost_tier: str = "standard"  # standard | premium（provider-flux 成本/质量路由依据）


REGISTRY: dict[str, ToolSpec] = {}


def register(spec: ToolSpec) -> ToolSpec:
    if spec.name in REGISTRY:
        raise ValueError(f"工具重复注册: {spec.name}")
    REGISTRY[spec.name] = spec
    return spec


def get_tool(name: str) -> ToolSpec:
    if name not in REGISTRY:
        raise KeyError(f"未注册的工具: {name}")
    return REGISTRY[name]


def list_tools(category: str | None = None) -> list[ToolSpec]:
    return [s for s in REGISTRY.values() if category is None or s.category == category]


def describe() -> list[dict[str, Any]]:
    """给前端 / Agent 用的工具清单（含参数元信息）。"""
    return [
        {
            "name": s.name,
            "label": s.label,
            "description": s.description,
                "category": s.category,
                "queued": s.queued,
                "cost_tier": s.cost_tier,
            "params": [
                {
                    "name": p.name,
                    "type": p.type,
                    "required": p.required,
                    "default": p.default,
                    "description": p.description,
                    "options": p.options,
                }
                for p in s.params
            ],
        }
        for s in REGISTRY.values()
    ]
