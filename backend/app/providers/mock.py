"""Mock Provider（离线可跑，用于 CI / 无 GPU 机器 / 测试）。

行为：mask=0 区域原样保留（满足「产品像素不变」）；mask=255 区域用纯色填充模拟
「换背景」。prompt 含明确颜色词时按语义取色（演示模式不能把「红色」显示成蓝色），
否则用 prompt 的稳定哈希派生颜色。确定性、可验证。
"""
from __future__ import annotations

import hashlib
import re

from PIL import Image

from app.providers.base import BaseProvider, FillRequest, FillResult, GenerateRequest, GenerateResult

# 颜色词优先级：多字词放前面，避免「白」先命中把「白底红字」误判为白。
_COLOR_WORDS: tuple[tuple[tuple[str, ...], tuple[int, int, int]], ...] = (
    (("纯白", "白底", "白色", "白色背景", "white", "ivory", "米白"), (255, 255, 255)),
    (("红色", "红底", "正红", "大红", "red", "crimson", "scarlet"), (220, 38, 38)),
    (("蓝色", "蓝底", "天蓝", "深蓝", "blue", "azure", "navy"), (37, 99, 235)),
    (("绿色", "绿底", "浅绿", "green", "emerald"), (34, 160, 90)),
    (("黄色", "黄底", "金黄", "yellow", "gold"), (240, 200, 40)),
    (("黑色", "黑底", "black"), (26, 26, 26)),
    (("灰色", "灰底", "grey", "gray"), (150, 150, 150)),
    (("紫色", "紫底", "purple", "violet"), (130, 80, 220)),
    (("粉色", "粉底", "pink"), (240, 130, 170)),
    (("橙色", "橙底", "orange"), (240, 140, 35)),
)


def _resolve_color(prompt: str) -> tuple[int, int, int]:
    """优先按 prompt 中的颜色词取色；无颜色词时用哈希派生稳定色。"""
    text = (prompt or "").lower()
    for words, rgb in _COLOR_WORDS:
        if any(word in text for word in words):
            return rgb
    h = hashlib.md5(text.encode()).hexdigest()
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


class MockProvider(BaseProvider):
    name = "mock"

    def fill(self, req: FillRequest) -> FillResult:
        img = req.image.convert("RGB").copy()
        arr = __import__("numpy").asarray(img).astype("uint8")
        m = __import__("numpy").asarray(req.mask.convert("L"))
        region = m >= 128
        arr[region] = _resolve_color(req.prompt)
        out = Image.fromarray(arr, "RGB")
        return FillResult(image=out, provider=self.name, seed=req.seed)

    def generate(self, req: GenerateRequest) -> GenerateResult:
        # 用 prompt 派生稳定底色 + 尺寸，模拟文生图结果（确定性、可验证）
        img = Image.new("RGB", (req.width, req.height), _resolve_color(req.prompt))
        return GenerateResult(image=img, provider=self.name, seed=req.seed)

    def upscale(self, image: Image.Image, scale: float, prompt: str = "") -> Image.Image:
        """离线档：Lanczos + 轻锐化（不调模型，明确标注 provider=mock）。"""
        size = (max(1, int(image.width * scale)), max(1, int(image.height * scale)))
        out = image.convert("RGB").resize(size, Image.Resampling.LANCZOS)
        return out.filter(__import__("PIL.ImageFilter", fromlist=["UnsharpMask"]).UnsharpMask(
            radius=1.2, percent=100, threshold=3,
        ))
