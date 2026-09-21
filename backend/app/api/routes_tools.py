"""统一工具执行路由。

- GET  /api/tools                 列出所有已注册工具及参数元信息（供前端自动生成表单 / Agent 调用）
- POST /api/tools/{name}/run       对单图执行工具
- POST /api/batches                批量：多图 × 工具 × 多尺寸交付
"""
from __future__ import annotations

import io
import uuid
import zipfile

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.core.store import get_bytes, get_image, put_bytes, put_image
from app.ratios import parse_many, size_of
from app.tools import describe, get_tool
from app.tools.base import ToolSpec

router = APIRouter(prefix="/api", tags=["tools"])


class RunIn(BaseModel):
    image_id: str
    params: dict = Field(default_factory=dict)


class BatchIn(BaseModel):
    image_ids: list[str]
    tool: str
    params: dict = Field(default_factory=dict)
    ratios: list[str] | None = None      # 需要多尺寸交付时传


def _load(image_id: str):
    img = get_image(image_id)
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"image_id 不存在: {image_id}")
    return img


def _run_tool(spec: ToolSpec, img, params: dict):
    try:
        return spec.handler(img, params)
    except KeyError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"参数缺失或非法: {e}")
    except Exception as e:
        # 契约要求：失败显式报错，绝不静默降级
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"工具执行失败: {e}")


@router.get("/tools")
def list_tools_api(user: str = Depends(get_current_user)):
    return {"tools": describe()}


@router.post("/tools/{name}/run")
def run_tool(name: str, body: RunIn, user: str = Depends(get_current_user)):
    try:
        spec = get_tool(name)
    except KeyError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"未注册的工具: {name}")
    img = _load(body.image_id)
    res = _run_tool(spec, img, body.params)

    result_id = uuid.uuid4().hex
    put_image(f"res:{result_id}", res.image)
    return {"result_id": result_id, "tool": name, "meta": res.meta}


@router.post("/batches")
def run_batch(body: BatchIn, user: str = Depends(get_current_user)):
    """批量：对每张图跑工具；若指定 ratios，再输出各投放尺寸并打包 ZIP。"""
    spec = get_tool(body.tool)
    ratios = parse_many(body.ratios)
    per_image: dict[str, dict] = {}
    zip_buf = io.BytesIO()

    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for iid in body.image_ids:
            img = _load(iid)
            res = _run_tool(spec, img, body.params)
            entry: dict = {"result_id": uuid.uuid4().hex}
            put_image(f"res:{entry['result_id']}", res.image)
            entry["meta"] = res.meta
            entry["sizes"] = {}

            if body.ratios is not None:
                deliver = get_tool("deliver")
                for r in ratios:
                    d = deliver.handler(res.image, {"ratio": str(r), "mode": "cover"})
                    rid = uuid.uuid4().hex
                    put_image(f"res:{rid}", d.image)
                    entry["sizes"][str(r)] = {"result_id": rid, "size": size_of(r)}
                    buf = io.BytesIO()
                    d.image.save(buf, "PNG")
                    zf.writestr(f"{iid[:8]}/{r}.png", buf.getvalue())
            else:
                buf = io.BytesIO()
                res.image.save(buf, "PNG")
                zf.writestr(f"{iid[:8]}.png", buf.getvalue())

            per_image[iid] = entry

    zip_id = uuid.uuid4().hex
    put_bytes(f"zip:{zip_id}", zip_buf.getvalue())
    return {"zip_id": zip_id, "tool": body.tool, "results": per_image,
            "ratios": [str(r) for r in ratios] if body.ratios is not None else None}


@router.get("/batches/{zip_id}/download")
def download_batch(zip_id: str, user: str = Depends(get_current_user)):
    from fastapi.responses import Response

    data = get_bytes(f"zip:{zip_id}")
    if not data:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "zip_id 不存在")
    return Response(content=data, media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{zip_id}.zip"'})
