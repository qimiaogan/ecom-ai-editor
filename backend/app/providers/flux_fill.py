"""FLUX.1 Fill Provider（真实实现，lazy import，仅在生产 / 有 Key 时启用）。

调用 BFL FLUX Fill 接口：base64 编码原图 + mask，提交后按异步 result 轮询取结果图。
失败时显式抛 ProviderError，绝不降级 mock（@b1-@b3）。
"""
from __future__ import annotations

import base64
import io
import time

import requests
from PIL import Image

from app.core.config import get_settings
from app.providers.base import BaseProvider, FillRequest, FillResult, ProviderError, redact_key


class FluxFillProvider(BaseProvider):
    name = "flux_fill"

    def _key(self, settings) -> str:
        """请求级 Key 优先；无 BYOK Key 时回落环境变量。"""
        return self.api_key or settings.flux_api_key or ""

    @staticmethod
    def _b64(img: Image.Image) -> str:
        buf = io.BytesIO()
        img.save(buf, "PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

    def fill(self, req: FillRequest) -> FillResult:
        settings = get_settings()
        key = self._key(settings).strip()
        if not key or key.lower() in {"false", "none", "null", "change-me"}:
            raise ProviderError("FLUX_API_KEY 未配置，无法调用真实模型")

        payload = {
            "image": self._b64(req.image),
            "mask": self._b64(req.mask),
            "prompt": req.prompt,
            "seed": req.seed,
            "num_images": 1,
        }
        headers = {
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }
        try:
            resp = requests.post(
                settings.flux_endpoint, headers=headers, json=payload,
                timeout=settings.provider_timeout,
            )
        except requests.RequestException as e:
            raise ProviderError(redact_key(f"FLUX 调用失败（网络）: {e}", key)) from e

        if resp.status_code >= 500:
            raise ProviderError(f"FLUX 模型返回 5xx: {resp.status_code}")
        resp.raise_for_status()

        data = resp.json()
        result_id = data.get("id")
        if not result_id:                      # 同步返回（部分托管方形态）
            out = self._fetch(data)
            return FillResult(image=out.convert("RGB"), provider=self.name, seed=req.seed)
        out = self._poll(result_id, settings)  # 异步轮询
        return FillResult(image=out.convert("RGB"), provider=self.name, seed=req.seed)

    def _fetch(self, data: dict) -> Image.Image:
        url = (
            data.get("result", {}).get("sample")
            or data.get("sample")
            or data.get("output")
        )
        if not url:
            raise ProviderError("FLUX 返回缺少结果图 URL")
        r = requests.get(url, timeout=get_settings().provider_timeout)
        r.raise_for_status()
        return Image.open(io.BytesIO(r.content))

    def _poll(self, result_id: str, settings) -> Image.Image:
        deadline = time.time() + settings.provider_timeout
        key = self._key(settings)
        while time.time() < deadline:
            r = requests.get(
                f"{settings.flux_result_endpoint}/{result_id}",
                headers={"Authorization": f"Bearer {key}"},
                timeout=settings.provider_timeout,
            )
            r.raise_for_status()
            d = r.json()
            status_ = d.get("status")
            if status_ == "Ready":
                return self._fetch(d)
            if status_ in ("Error", "Failed"):
                raise ProviderError(redact_key(f"FLUX 任务失败: {d.get('error') or d}", key))
            time.sleep(1)
        raise ProviderError("FLUX 轮询超时")
