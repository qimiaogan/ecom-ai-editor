"""换背景编辑路由（保留对外接口形状，内部委托工具注册表，避免重复实现）。

- POST /api/edit/background-replace        ：同步执行
- GET  /api/edit/background-replace/stream  ：SSE 流式进度
"""
from __future__ import annotations

import asyncio
import json
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.api.deps import (
    get_current_plan,
    get_current_user,
    provider_context as use_provider_context,
    provider_context_from_request,
)
from app.core.config import plan_limit
from app.core.store import (
    consume_quota, get_image, log_edit, owner_allowed, owner_of, put_image,
)
from app.providers.base import ProviderError
from app.tools import get_tool

router = APIRouter(prefix="/api/edit", tags=["edit"])

logger = logging.getLogger(__name__)


class BrushStrokeIn(BaseModel):
    x: int
    y: int
    radius: int
    value: int = Field(255, ge=0, le=255)


class BackgroundReplaceIn(BaseModel):
    image_id: str
    prompt: str
    brush_strokes: list[BrushStrokeIn] = Field(default_factory=list)
    provider: str | None = None
    seed: int | None = None
    lighting: float = 1.0
    grain: float = 0.6


def _consume(user: str, plan: str, n: int = 1) -> bool:
    """免费档沿用默认额度（兼容既有调用），付费档按套餐上限计量。"""
    if plan == "free":
        return consume_quota(user, n)
    return consume_quota(user, n, limit=plan_limit(plan))


def _load(image_id: str, user: str):
    # M1（A01）：资源归属校验；存在与否与授权统一返回 404（IDOR 防护）
    if not owner_allowed(owner_of(image_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    img = get_image(image_id)
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    return img


def _params(inp: BackgroundReplaceIn) -> dict:
    return {
        "prompt": inp.prompt,
        "provider": inp.provider,
        "seed": inp.seed,
        "lighting": inp.lighting,
        "grain": inp.grain,
        "strokes": [(s.x, s.y, s.radius, s.value) for s in inp.brush_strokes] or None,
    }


@router.post("/background-replace")
def background_replace(
    inp: BackgroundReplaceIn,
    request: Request = None,  # type: ignore[assignment]
    user: str = Depends(get_current_user),
    plan: str = Depends(get_current_plan),
):
    spec = get_tool("background_replace")
    img = _load(inp.image_id, user)
    if not _consume(user, plan):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额已用尽")
    try:
        with use_provider_context(provider_context_from_request(request)):
            res = spec.handler(img, _params(inp))
    except ValueError as e:                       # 仅白名单错误可回显，其余按内部错误 502
        if str(e).startswith("未知 provider:"):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
        logger.exception("background-replace 参数错误")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "工具执行失败，请稍后重试")
    except (ProviderError, RuntimeError) as e:    # 缺 Key / 模型 5xx / 超时（@b1-@b3）→ 502
        # M2：内部细节仅记日志，不回显客户端
        logger.exception("background-replace 执行失败")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "工具执行失败，请稍后重试")
    result_id = uuid.uuid4().hex
    put_image(f"res:{result_id}", res.image, owner=user)
    log_edit(user, "background_replace", inp.image_id, result_id, res.meta)
    return {"result_id": result_id, "meta": res.meta}


@router.get("/background-replace/stream")
async def background_replace_stream(
    request: Request,
    image_id: str = Query(...),
    prompt: str = Query(...),
    provider: str | None = Query(None),
    user: str = Depends(get_current_user),
    plan: str = Depends(get_current_plan),
):
    """SSE：select → fill → fuse → done，结束带 result_id。"""
    img = _load(image_id, user)  # 先校验归属：越权请求不得先扣配额再在线程内失败
    if not _consume(user, plan):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额已用尽")
    queue: asyncio.Queue = asyncio.Queue()
    ctx = provider_context_from_request(request)

    def _run():
        spec = get_tool("background_replace")
        with use_provider_context(ctx):
            queue.put_nowait(("select", "选区：自动/笔刷生成 mask"))
            res = spec.handler(img, {"prompt": prompt, "provider": provider})
            queue.put_nowait(("fill", "填充：模型 inpaint 完成"))
            queue.put_nowait(("fuse", "融合：去痕处理完成"))
        return res

    async def gen():
        fut = asyncio.create_task(asyncio.to_thread(_run))
        while True:
            try:
                step, msg = await asyncio.wait_for(queue.get(), timeout=0.05)
            except asyncio.TimeoutError:
                if fut.done():
                    break
                continue
            yield f"data: {json.dumps({'step': step, 'msg': msg}, ensure_ascii=False)}\n\n"
        res = fut.result()
        result_id = uuid.uuid4().hex
        put_image(f"res:{result_id}", res.image, owner=user)
        log_edit(user, "background_replace", image_id, result_id)
        yield f"data: {json.dumps({'step': 'done', 'result_id': result_id}, ensure_ascii=False)}\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream; charset=utf-8")
