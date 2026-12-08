"""Provider 注册表（契约 MF2 策略/路由层）。

按名称返回实例；默认取 settings.effective_provider（受 FORCE_MOCK 控制）。
新增模型只需在此注册，业务代码零改动。
"""
from __future__ import annotations

from app.core.config import get_settings
from app.providers.base import BaseProvider
from app.providers.mock import MockProvider


_REGISTRY: dict[str, type[BaseProvider]] = {
    "mock": MockProvider,
    "flux_fill": None,  # 运行时 lazy import，避免无 Key 时报错
    "dashscope": None,
}


def get_provider(name: str | None = None, api_key: str | None = None) -> BaseProvider:
    """按名称构造 Provider；api_key 仅本次实例持有，绝不写全局配置。"""
    settings = get_settings()
    name = name or settings.effective_provider
    if name == "mock":
        return MockProvider()
    if name in ("flux_fill", "dashscope"):
        # lazy import 真实 provider，缺依赖/缺 Key 时抛明确错误（不静默降级）
        if name == "flux_fill":
            from app.providers.flux_fill import FluxFillProvider
            return FluxFillProvider(api_key=api_key)
        from app.providers.dashscope import DashScopeProvider
        return DashScopeProvider(api_key=api_key)
    raise ValueError(f"未知 provider: {name}")
