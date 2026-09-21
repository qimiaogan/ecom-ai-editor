"""Mock Provider（离线可跑，用于 CI / 无 GPU 机器 / 测试）。

行为：mask=0 区域原样保留（满足「产品像素不变」）；mask=255 区域用
与原图边缘取色的纯色填充，模拟「换背景」结果。确定性、可验证。
"""
from __future__ import annotations

import hashlib

from PIL import Image

from app.providers.base import BaseProvider, FillRequest, FillResult, GenerateRequest, GenerateResult


class MockProvider(BaseProvider):
    name = "mock"

    def fill(self, req: FillRequest) -> FillResult:
        img = req.image.convert("RGB").copy()
        arr = __import__("numpy").asarray(img).astype("uint8")
        m = __import__("numpy").asarray(req.mask.convert("L"))
        # 用 prompt 派生稳定填充色（模拟不同背景）
        h = hashlib.md5(req.prompt.encode()).hexdigest()
        color = tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))
        region = m >= 128
        arr[region] = color
        out = Image.fromarray(arr, "RGB")
        return FillResult(image=out, provider=self.name, seed=req.seed)

    def generate(self, req: GenerateRequest) -> GenerateResult:
        # 用 prompt 派生稳定底色 + 尺寸，模拟文生图结果（确定性、可验证）
        h = hashlib.md5(req.prompt.encode()).hexdigest()
        color = tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))
        img = Image.new("RGB", (req.width, req.height), color)
        return GenerateResult(image=img, provider=self.name, seed=req.seed)
