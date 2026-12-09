"""FastAPI 应用工厂。"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_assets import router as assets_router
from app.api.routes_auth import router as auth_router
from app.api.routes_history import router as history_router
from app.api.routes_edit import router as edit_router
from app.api.routes_export import router as export_router
from app.api.routes_tools import router as tools_router
from app.api.routes_upload import router as upload_router
from app.core.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        from app.core.db import init_db
        init_db()
    except Exception:
        # mock / 测试模式下 PG 不可用时忽略
        pass
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="电商 AI 修图工作台", version="0.1.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        # 显式白名单：BYOK 的两个自定义头必须放行预检，其余头一律拒绝。
        allow_headers=["Authorization", "Content-Type", "Accept",
                       "X-Provider-Name", "X-Provider-Key"],
    )

    from app.api.routes_billing import router as billing_router
    from app.api.routes_layers import router as layers_router
    from app.api.routes_agent import router as agent_router
    from app.api.routes_cms import router as cms_router
    from app.api.routes_library import router as library_router
    from app.api.routes_true_layers import router as true_layers_router

    for r in (auth_router, upload_router, edit_router, tools_router, export_router, assets_router, history_router, billing_router, layers_router, agent_router, cms_router, library_router, true_layers_router):
        app.include_router(r)

    @app.get("/health")
    def health():
        return {"status": "ok", "provider": settings.effective_provider}

    # 前端 Vite/Nginx 只代理 /api，补同义端点供工作台读取 provider 状态。
    app.add_api_route("/api/health", health, methods=["GET"])

    return app


app = create_app()
