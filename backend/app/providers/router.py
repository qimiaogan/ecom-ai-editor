"""Provider 路由（provider-flux：质量 / 成本路由层）。

resolve_provider 是业务代码（builtin 工具）的统一入口：
- 显式 provider 优先；未知名 → ValueError（@s6，映射 400）；
  强制 mock 下请求真实 provider → ProviderError（@b4，显式拒绝，不静默降级）；
- FORCE_MOCK=true 且无显式 → MockProvider（@s2）；
- 否则按工具 cost_tier 选 premium / 标准真实模型（@s3）。

绝不静默降级：缺 Key / 模型失败由 Provider 抛 ProviderError，由上层映射 error 事件。
"""
from __future__ import annotations

from app.api.deps import current_provider_context
from app.core.config import get_settings
from app.providers.base import BaseProvider, ProviderError
from app.providers.mock import MockProvider
from app.providers.registry import get_provider


def resolve_provider(tool_name: str | None = None, explicit: str | None = None) -> BaseProvider:
    """解析 Provider；请求头中的 BYOK 服务商优先于工具表单，Key 只随实例存在。"""
    settings = get_settings()
    ctx = current_provider_context()
    if ctx.provider:
        explicit = ctx.provider

    if explicit:
        if explicit == "mock":
            return MockProvider()
        if explicit in ("flux_fill", "dashscope"):
            if settings.force_mock and not ctx.api_key:
                raise ProviderError(
                    f"FORCE_MOCK=true 时禁用真实 provider（请求了 {explicit}），避免静默降级"
                )
            return get_provider(explicit, api_key=ctx.api_key or None)
        raise ValueError(f"未知 provider: {explicit}")

    if settings.force_mock and not ctx.api_key:
        return MockProvider()

    tier = "standard"
    if tool_name:
        try:
            from app.tools import get_tool  # lazy：避免与 builtin 的循环导入
            tier = getattr(get_tool(tool_name), "cost_tier", "standard")
        except Exception:
            tier = "standard"

    target = settings.premium_provider if tier == "premium" else settings.standard_provider
    return get_provider(target, api_key=ctx.api_key or None)
