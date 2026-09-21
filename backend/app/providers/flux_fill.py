"""FLUX.1 Fill Provider（真实实现，lazy import，仅在生产/有 Key 时启用）。

契约默认模型。调用 BFL / Replicate / 自建推理服务的 inpaint 接口。
注：本文件只在 provider=flux_fill 且配置了 API Key 时被加载。
"""
from __future__ import annotations

import io

import requests
from PIL import Image

from app.core.config import get_settings
from app.providers.base import BaseProvider, FillRequest, FillResult

_settings = get_settings()


class FluxFillProvider(BaseProvider):
    name = "flux_fill"

    def fill(self, req: FillRequest) -> FillResult:
        if not _settings.flux_api_key:
            raise RuntimeError("FLUX_API_KEY 未配置，无法调用真实模型")
        # 真实调用骨架（按所选托管方替换 endpoint / 鉴权）
        buf_img, buf_mask = io.BytesIO(), io.BytesIO()
        req.image.save(buf_img, "PNG")
        req.mask.save(buf_mask, "PNG")
        resp = requests.post(
            "https://api.bfl.ai/v1/flux-pro-fill",
            headers={"Authorization": f"Bearer {_settings.flux_api_key}"},
            json={
                "image": buf_img.getvalue(),
                "mask": buf_mask.getvalue(),
                "prompt": req.prompt,
                "seed": req.seed,
            },
            timeout=120,
        )
        resp.raise_for_status()
        out = Image.open(io.BytesIO(requests.get(resp.json()["result_url"]).content))
        return FillResult(image=out.convert("RGB"), provider=self.name, seed=req.seed)
