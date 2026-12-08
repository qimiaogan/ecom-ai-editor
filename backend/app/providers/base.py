"""Provider 抽象（契约 MF2 要求：可切换、失败不静默降级）。

每个 Provider 负责「在给定区域(mask)内，按 prompt 生成新像素」。
基类定义统一接口；mock 离线可跑，flux_fill / dashscope 为真实实现（lazy import）。
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional

from PIL import Image


@dataclass
class FillRequest:
    image: Image.Image          # 原图（产品像素，必须保留）
    mask: Image.Image           # 单通道 mask：255=要重绘区域，0=保留
    prompt: str                 # 生图描述（如 "干净的白色摄影棚背景"）
    seed: Optional[int] = None
    negative_prompt: str = ""


@dataclass
class FillResult:
    image: Image.Image          # 合成后的整图（产品区应与原图一致）
    provider: str
    seed: Optional[int] = None


@dataclass
class GenerateRequest:
    prompt: str                 # 文生图描述
    negative_prompt: str = ""
    seed: Optional[int] = None
    width: int = 1024
    height: int = 1024


@dataclass
class GenerateResult:
    image: Image.Image          # 生成的整图
    provider: str
    seed: Optional[int] = None


class ProviderError(RuntimeError):
    """模型调用失败（缺 Key / 5xx / 超时 / 任务失败）。必须显式抛出，绝不静默降级。"""
    # 安全边界：message 中绝不拼接 API Key / 内部栈（@b7）


def redact_key(text: str, key: str | None) -> str:
    """把异常文本中出现的 Key 替换成掩码，避免日志/错误回显泄漏凭证。"""
    if not key:
        return text
    return text.replace(key, "***")


class BaseProvider(ABC):
    name: str = "base"

    def __init__(self, api_key: str | None = None) -> None:
        """请求级 Key 仅保存在实例内存；无 Key 时回落环境变量。"""
        self.api_key = (api_key or "").strip() or None

    @abstractmethod
    def fill(self, req: FillRequest) -> FillResult:
        ...

    def validate_product_preserved(self, original: Image.Image, result: Image.Image, mask: Image.Image) -> bool:
        """契约 @s4：mask=0 区域结果必须与原图逐像素一致（允许极小容差）。"""
        import numpy as np

        o = np.asarray(original.convert("RGB")).astype(int)
        r = np.asarray(result.convert("RGB")).astype(int)
        m = np.asarray(mask.convert("L"))
        keep = m == 0
        if not keep.any():
            return True
        diff = np.abs(o[keep] - r[keep]).max()
        return diff <= 2  # 容忍 JPEG 级噪声

    def generate(self, req: GenerateRequest) -> GenerateResult:
        """文生图：默认不支持，真实 provider 需各自实现（绝不静默降级）。"""
        raise ProviderError(f"provider {self.name} 不支持文生图")

    def upscale(self, image: Image.Image, scale: float, prompt: str = "") -> Image.Image:
        """超分：用全图 mask 调 fill 让模型在目标尺寸上重绘细节（真实 provider 覆盖）。

        默认实现即真模型路径——先在目标尺寸画布上生成，再由 fill 补细节；
        MockProvider 覆写为本地 Lanczos，保证离线可跑（不静默冒充真模型）。
        """
        size = (max(1, int(image.width * scale)), max(1, int(image.height * scale)))
        resampled = image.convert("RGB").resize(size, Image.Resampling.LANCZOS)
        filled = self.fill(FillRequest(
            image=resampled,
            mask=Image.new("L", size, 255),
            prompt=prompt or "提高图片清晰度与细节，保留商品原色与构图",
        ))
        return filled.image
