"""统一工具执行路由。

- GET  /api/tools                 列出所有已注册工具及参数元信息（供前端自动生成表单 / Agent 调用）
- POST /api/tools/{name}/run       对单图执行工具
- POST /api/batches                批量：多图 × 工具 × 多尺寸交付
"""
from __future__ import annotations

import io
import logging
import uuid
import zipfile

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.api.deps import (
    get_current_plan,
    get_current_user,
    provider_context as use_provider_context,
    provider_context_from_request,
)
from app.core.config import get_settings, plan_limit
from app.core.store import (
    asset_owner,
    consume_quota,
    get_asset_image,
    get_bytes,
    get_image,
    get_layer_document,
    update_layer_document,
    log_edit,
    owner_allowed,
    owner_of,
    put_bytes,
    put_image,
    remaining_quota,
)
from app.ratios import parse_many, size_of
from app.tools import describe, get_tool
from app.tools.base import ToolSpec

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["tools"])


class RunIn(BaseModel):
    image_id: str | None = None
    params: dict = Field(default_factory=dict)


class BatchIn(BaseModel):
    image_ids: list[str]
    tool: str
    params: dict = Field(default_factory=dict)
    ratios: list[str] | None = None      # 需要多尺寸交付时传


def _consume(user: str, plan: str, n: int = 1) -> bool:
    """免费档沿用默认额度（兼容既有调用），付费档按套餐上限计量。"""
    if plan == "free":
        return consume_quota(user, n)
    return consume_quota(user, n, limit=plan_limit(plan))


def _load(image_id: str, user: str):
    # M1（A01）：资源归属校验；未记录 owner 视为兼容放行。
    # 存在与否与是否授权统一返回 404，避免泄露资源是否存在（IDOR 防护）。
    if not owner_allowed(owner_of(image_id), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    img = get_image(image_id)
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    return img


def _run_tool(spec: ToolSpec, img, params: dict):
    try:
        return spec.handler(img, params)
    except KeyError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "参数缺失或非法")
    except Exception as e:
        # M2：失败显式报错（绝不静默降级），但内部细节仅记日志、不回显客户端
        logger.exception("工具 %s 执行失败", spec.name)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "工具执行失败，请稍后重试")


def _check_bg_asset(params: dict, user: str):
    """background_replace 的 bg_asset_id 边界（@b1 存在 / @b2 越权统一 404）。

    校验通过后把「已授权的素材图」注入 params，避免 handler 重复加载或越权访问。
    """
    aid = params.get("bg_asset_id")
    if not aid:
        return
    if not owner_allowed(asset_owner(aid), user) or get_asset_image(aid) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    params["_bg_asset_image"] = get_asset_image(aid)


@router.get("/tools")
def list_tools_api(user: str = Depends(get_current_user)):
    return {"tools": describe()}


@router.get("/usage")
def usage_api(user: str = Depends(get_current_user), plan: str = Depends(get_current_plan)):
    """订阅套餐与今日剩余额度（供前端展示）。"""
    limit = plan_limit(plan)
    remaining = remaining_quota(user, limit)
    return {"plan": plan, "limit": limit, "used": limit - remaining, "remaining": remaining}


@router.post("/tools/{name}/run")
def run_tool(
    name: str,
    body: RunIn,
    request: Request = None,  # type: ignore[assignment]
    user: str = Depends(get_current_user),
    plan: str = Depends(get_current_plan),
):
    try:
        spec = get_tool(name)
    except KeyError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "工具不存在")
    # generate 类工具（文生图）无需源图；其余工具必须提供 image_id
    if spec.category == "generate":
        img = None
        width = int(body.params.get("width", 1024))
        height = int(body.params.get("height", 1024))
        if not (64 <= width <= 2048 and 64 <= height <= 2048) or width * height > 4_000_000:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "生成尺寸超出允许范围")
    else:
        if not body.image_id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "该工具需要 image_id")
        img = _load(body.image_id, user)
        # 图层以服务端文档为准：忽略客户端自报 layers，锁定层不可编辑
        if name in ("background_replace", "recolor", "erase", "matting", "replace_region", "adjust"):
            body.params["layers"] = get_layer_document(user, body.image_id)["layers"]
    if not _consume(user, plan):  # 单图 1 单位，按套餐档位，超额 429
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额已用尽")
    if name == "background_replace":
        _check_bg_asset(body.params, user)  # @b1 存在 / @b2 越权统一 404
        # @b5 三种背景来源（solid_color / bg_asset_id / prompt）都没有 → 400
        sources = (body.params.get("solid_color"), body.params.get("bg_asset_id"), (body.params.get("prompt") or "").strip())
        if not any(sources):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "background_replace 必须提供 solid_color、bg_asset_id 或 prompt")
    with use_provider_context(provider_context_from_request(request)):
        res = _run_tool(spec, img, body.params)

    result_id = uuid.uuid4().hex
    put_image(f"res:{result_id}", res.image, owner=user)
    # 多输出工具（layer_split）：逐张持久化，并把层 id 写入 meta 与服务端图层文档
    if res.assets:
        layer_ids: list[str] = []
        for key, extra in res.assets.items():
            extra_id = uuid.uuid4().hex
            put_image(f"res:{extra_id}", extra, owner=user)
            res.meta[f"{key}_result_id"] = extra_id
            layer_ids.append(extra_id)
        if body.image_id and layer_ids:
            doc = get_layer_document(user, body.image_id)
            layers = list(doc["layers"]) + [
                {"id": rid, "visible": True, "locked": False, "opacity": 1.0}
                for rid in layer_ids
            ]
            update_layer_document(user, body.image_id, layers)
    log_edit(user, name, body.image_id, result_id, res.meta)  # 审计 + 撤销重做基线
    return {"result_id": result_id, "tool": name, "meta": res.meta}


@router.post("/batches")
def run_batch(
    body: BatchIn,
    request: Request = None,  # type: ignore[assignment]
    user: str = Depends(get_current_user),
    plan: str = Depends(get_current_plan),
):
    """批量：对每张图跑工具；若指定 ratios，再输出各投放尺寸并打包 ZIP。

    M3（A04 滥用）：空批 / 超量 / 打包体积超限显式拒绝。
    M1（A01）：每张图按 owner 校验归属。
    """
    settings = get_settings()
    if not body.image_ids:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "批量图片不能为空")
    if len(body.image_ids) > settings.max_batch:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "批量数量超过上限")
    try:
        spec = get_tool(body.tool)
    except KeyError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "未知工具")
    if spec.category == "generate":
        width = int(body.params.get("width", 1024))
        height = int(body.params.get("height", 1024))
        if not (64 <= width <= 2048 and 64 <= height <= 2048) or width * height > 4_000_000:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "生成尺寸超出允许范围")

    if not _consume(user, plan, len(body.image_ids)):  # 批量按张消耗，超额 429
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "今日配额已用尽")

    if body.tool == "background_replace":
        _check_bg_asset(body.params, user)  # @b1 / @b2 边界
        sources = (body.params.get("solid_color"), body.params.get("bg_asset_id"), (body.params.get("prompt") or "").strip())
        if not any(sources):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "background_replace 必须提供 solid_color、bg_asset_id 或 prompt")

    ratios = parse_many(body.ratios)
    per_image: dict[str, dict] = {}
    zip_buf = io.BytesIO()

    with use_provider_context(provider_context_from_request(request)):
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for iid in body.image_ids:
                img = _load(iid, user)
                res = _run_tool(spec, img, body.params)
                entry: dict = {"result_id": uuid.uuid4().hex}
                put_image(f"res:{entry['result_id']}", res.image, owner=user)
                for key, extra in res.assets.items():
                    extra_id = uuid.uuid4().hex
                    put_image(f"res:{extra_id}", extra, owner=user)
                    res.meta[f"{key}_result_id"] = extra_id
                log_edit(user, body.tool, iid, entry["result_id"], res.meta)
                entry["meta"] = res.meta
                entry["sizes"] = {}

                if body.ratios is not None:
                    deliver = get_tool("deliver")
                    for r in ratios:
                        d = deliver.handler(res.image, {"ratio": str(r), "mode": "cover"})
                        rid = uuid.uuid4().hex
                        put_image(f"res:{rid}", d.image, owner=user)
                        entry["sizes"][str(r)] = {"result_id": rid, "size": size_of(r)}
                        buf = io.BytesIO()
                        d.image.save(buf, "PNG")
                        zf.writestr(f"{iid[:8]}/{r}.png", buf.getvalue())
                else:
                    buf = io.BytesIO()
                    res.image.save(buf, "PNG")
                    zf.writestr(f"{iid[:8]}.png", buf.getvalue())

                per_image[iid] = entry

    data = zip_buf.getvalue()
    if len(data) > settings.max_zip_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "打包结果过大")
    zip_id = uuid.uuid4().hex
    put_bytes(f"zip:{zip_id}", data, owner=user)
    return {"zip_id": zip_id, "tool": body.tool, "results": per_image,
            "ratios": [str(r) for r in ratios] if body.ratios is not None else None}


@router.get("/batches/{zip_id}/download")
def download_batch(zip_id: str, user: str = Depends(get_current_user)):
    from fastapi.responses import Response

    # M1（A01）：ZIP 归属校验；存在与否与授权统一返回 404，避免泄露
    if not owner_allowed(owner_of(f"zip:{zip_id}"), user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    data = get_bytes(f"zip:{zip_id}")
    if not data:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "资源不存在或无权访问")
    return Response(content=data, media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{zip_id}.zip"'})
