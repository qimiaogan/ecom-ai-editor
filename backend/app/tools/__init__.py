"""工具注册表入口：导入本包即完成所有内置工具注册。"""

from app.tools import builtin  # noqa: F401  触发 register()
from app.tools.base import REGISTRY, ToolResult, ToolSpec, describe, get_tool, list_tools

__all__ = ["REGISTRY", "ToolSpec", "ToolResult", "describe", "get_tool", "list_tools", "builtin"]
