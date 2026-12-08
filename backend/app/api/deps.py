"""FastAPI 依赖与请求级 BYOK 上下文。

Key 只存在于当前请求的 ContextVar，不进入 Pydantic 参数、meta、队列或日志。
"""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Iterator

from fastapi import HTTPException, Request, status

from app.core.security import get_current_plan, get_current_user

_HEADER_PROVIDER = "x-provider-name"
_HEADER_KEY = "x-provider-key"
_MAX_KEY_LENGTH = 4096


@dataclass(frozen=True)
class ProviderContext:
    """一次请求内的模型凭证；repr 显式隐藏 Key。"""

    provider: str | None = None
    api_key: str = field(default="", repr=False)

    def is_empty(self) -> bool:
        return not self.provider and not self.api_key


_EMPTY = ProviderContext()
_provider_ctx: ContextVar[ProviderContext] = ContextVar("provider_ctx", default=_EMPTY)


def current_provider_context() -> ProviderContext:
    return _provider_ctx.get()


@contextmanager
def provider_context(ctx: ProviderContext) -> Iterator[None]:
    """在单个请求/线程执行段内设置 BYOK 上下文，退出即恢复。"""
    token = _provider_ctx.set(ctx)
    try:
        yield
    finally:
        _provider_ctx.reset(token)


def provider_context_from_request(request: Request | None) -> ProviderContext:
    """只读请求头构造上下文；超长 Key 直接拒绝，不回显内容。"""
    if request is None:  # 兼容既有单测直接调用路由函数
        return _EMPTY
    provider = request.headers.get(_HEADER_PROVIDER) or None
    api_key = request.headers.get(_HEADER_KEY) or ""
    if len(api_key) > _MAX_KEY_LENGTH:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "模型 Key 过长")
    if provider and len(provider) > 64:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "服务商名称过长")
    return ProviderContext(provider=provider, api_key=api_key)
