"""DashScope 通义万相 inpaint Provider（真实实现，lazy import）。

通义万相 wanx 图像编辑（inpainting）：提交异步任务，轮询直到 SUCCEEDED 取结果图。
失败显式抛 ProviderError，绝不降级 mock（@b2-@b3）。
"""
from __future__ import annotations

import base64
import io
import time

import requests
from PIL import Image

from app.core.config import get_settings
from app.providers.base import (
    BaseProvider, FillRequest, FillResult, GenerateRequest, GenerateResult, ProviderError, redact_key,
)


class DashScopeProvider(BaseProvider):
    name = "dashscope"

    def _key(self, settings) -> str:
        """请求级 Key 优先；无 BYOK Key 时回落环境变量。"""
        return self.api_key or settings.dashscope_api_key or ""

    @staticmethod
    def _b64(img: Image.Image) -> str:
        buf = io.BytesIO()
        img.save(buf, "PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

    @staticmethod
    def _fit(img: Image.Image, size: tuple[int, int]) -> Image.Image:
        """万相要求边长 512~4096；等比缩放（小图放大、大图缩小）。"""
        w, h = img.size
        scale = max(512 / w, 512 / h, 1.0)
        scale = min(scale, 4096 / max(w, h))
        target = (max(512, min(4096, round(w * scale))),
                  max(512, min(4096, round(h * scale))))
        method = Image.Resampling.NEAREST if img.mode == "L" else Image.Resampling.LANCZOS
        return img.resize(target, method)

    def fill(self, req: FillRequest) -> FillResult:
        settings = get_settings()
        key = self._key(settings)
        if not key:
            raise ProviderError("DASHSCOPE_API_KEY 未配置，无法调用真实模型")

        original_size = req.image.size
        fitted_image = self._fit(req.image.convert("RGB"), original_size)
        fitted_mask = req.mask.convert("L").resize(
            fitted_image.size, Image.Resampling.NEAREST
        )
        payload = {
            "model": "wanx2.1-imageedit",
            "input": {
                "function": "description_edit_with_mask",
                "prompt": req.prompt,
                "base_image_url": self._b64(fitted_image),
                "mask_image_url": self._b64(fitted_mask),
            },
            "parameters": {"n": 1},
        }
        headers = {
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-DashScope-Async": "enable",
        }
        try:
            resp = requests.post(
                settings.dashscope_endpoint, headers=headers, json=payload,
                timeout=settings.provider_timeout,
            )
        except requests.RequestException as e:
            raise ProviderError(redact_key(f"DashScope 调用失败（网络）: {e}", key)) from e

        if resp.status_code >= 500:
            raise ProviderError(f"DashScope 返回 5xx: {resp.status_code}")
        resp.raise_for_status()

        data = resp.json()
        task_id = data.get("output", {}).get("task_id") or data.get("task_id")
        if not task_id:
            raise ProviderError("DashScope 未返回 task_id")
        out = self._poll(task_id, settings)
        restored = out.convert("RGB").resize(original_size, Image.Resampling.LANCZOS)
        return FillResult(image=restored, provider=self.name, seed=req.seed)

    def _poll(self, task_id: str, settings) -> Image.Image:
        deadline = time.time() + settings.provider_timeout
        key = self._key(settings)
        while time.time() < deadline:
            r = requests.get(
                f"{settings.dashscope_task_endpoint}/{task_id}",
                headers={"Authorization": f"Bearer {key}"},
                timeout=settings.provider_timeout,
            )
            r.raise_for_status()
            d = r.json()
            status_ = d.get("output", {}).get("task_status") or d.get("task_status")
            if status_ == "SUCCEEDED":
                url = d["output"]["results"][0]["url"]
                img_resp = requests.get(url, timeout=settings.provider_timeout)
                img_resp.raise_for_status()
                return Image.open(io.BytesIO(img_resp.content))
            if status_ in ("FAILED", "UNKNOWN"):
                raise ProviderError(redact_key(f"DashScope 任务失败: {d.get('output') or d}", key))
            time.sleep(2)
        raise ProviderError("DashScope 轮询超时")

    def generate(self, req: GenerateRequest) -> GenerateResult:
        """文生图：wanx2.1-t2i-turbo（异步任务 + 轮询），失败显式抛错。"""
        settings = get_settings()
        key = self._key(settings)
        if not key:
            raise ProviderError("DASHSCOPE_API_KEY 未配置，无法调用真实模型")
        payload = {
            "model": "wanx2.1-t2i-turbo",
            "input": {"text": req.prompt, "prompt": req.prompt},
            "parameters": {
                "size": f"{req.height}*{req.width}",
                "n": 1,
                **({"seed": req.seed} if req.seed is not None else {}),
            },
        }
        headers = {
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-DashScope-Async": "enable",
        }
        try:
            resp = requests.post(
                settings.dashscope_t2i_endpoint, headers=headers, json=payload,
                timeout=settings.provider_timeout,
            )
        except requests.RequestException as e:
            raise ProviderError(redact_key(f"DashScope 文生图调用失败（网络）: {e}", key)) from e
        if resp.status_code >= 500:
            raise ProviderError(f"DashScope 返回 5xx: {resp.status_code}")
        resp.raise_for_status()
        task_id = resp.json().get("output", {}).get("task_id")
        if not task_id:
            raise ProviderError("DashScope 文生图未返回 task_id")
        out = self._poll(task_id, settings).convert("RGB").resize(
            (req.width, req.height), Image.Resampling.LANCZOS
        )
        return GenerateResult(image=out, provider=self.name, seed=req.seed)
