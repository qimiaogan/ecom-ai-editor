"""DashScope 通义万相 inpaint Provider（真实实现，lazy import）。

作为 FLUX 的备选/降本路线。接口形态随官方 SDK 调整。
"""
from __future__ import annotations

import io

from PIL import Image

from app.core.config import get_settings
from app.providers.base import BaseProvider, FillRequest, FillResult

_settings = get_settings()


class DashScopeProvider(BaseProvider):
    name = "dashscope"

    def fill(self, req: FillRequest) -> FillResult:
        if not _settings.dashscope_api_key:
            raise RuntimeError("DASHSCOPE_API_KEY 未配置")
        # 真实调用骨架：dashscope.ImageSynthesis / inpainting
        buf_img, buf_mask = io.BytesIO(), io.BytesIO()
        req.image.save(buf_img, "PNG")
        req.mask.save(buf_mask, "PNG")
        # from dashscope import ImageSynthesis  # lazy
        raise NotImplementedError("接入 DashScope inpaint SDK 后实现")
