"""全局配置（pydantic-settings）。

设计原则：所有外部依赖（PG/Redis/MinIO/模型）均为「可选」——mock 模式下
应用可启动、全链路可跑通，满足契约对「离线可验证」的要求。
"""
from __future__ import annotations

from functools import lru_cache

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "dev"
    secret_key: str = "change-me-in-prod"
    access_token_expire_minutes: int = 1440

    default_provider: str = "mock"
    force_mock: bool = True  # CI / 无 GPU 机器强制走 mock

    database_url: str = "sqlite:///./ecom.db"
    redis_url: str = "redis://localhost:6379/0"

    minio_endpoint: str = "localhost:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "ecom-ai-editor"
    minio_secure: bool = False

    flux_api_key: str = ""
    dashscope_api_key: str = ""

    # provider-flux：质量 / 成本路由（force_mock=false 时按工具 cost_tier 选真实模型）
    premium_provider: str = "flux_fill"      # cost_tier=premium 走 FLUX Fill
    standard_provider: str = "dashscope"     # cost_tier=standard 走通义万相（降本）
    flux_endpoint: str = "https://api.bfl.ai/v1/flux-pro-1.0-fill"
    flux_result_endpoint: str = "https://api.bfl.ai/v1/get-result"
    dashscope_endpoint: str = (
        "https://dashscope.aliyuncs.com/api/v1/services/aigc/image2image/image-synthesis"
    )
    dashscope_task_endpoint: str = "https://dashscope.aliyuncs.com/api/v1/tasks"
    provider_timeout: int = 120

    # 安全护栏：批量端点上限（HANDOFF ⑥ M3 — A04 滥用）
    max_batch: int = 50                          # 单次批量最大图片数
    max_zip_bytes: int = 20 * 1024 * 1024        # 打包结果体积上限（20MB）

    # 背景素材库（bg-asset-library）：单素材体积上限（@b4 — 10MB）
    max_asset_bytes: int = 10 * 1024 * 1024

    # 用量配额（usage-quota）：免费层每日工具执行上限（A04 滥用防护，订阅计费基座）
    quota_daily: int = 100

    # 主体分割（sam-segmentation）：auto=尝试 rembg/SAM 失败回退；rembg=严格；corner=强制启发式
    matting_provider: str = "auto"  # auto | rembg | corner

    # 生产部署时设为逗号分隔的前端域名；dev 默认 * 便于本机联调。
    cors_origins: str = "*"

    @field_validator("matting_provider")
    @classmethod
    def _validate_matting_provider(cls, v: str) -> str:
        if v not in {"auto", "rembg", "corner"}:
            raise ValueError("matting_provider 必须是 auto / rembg / corner")
        return v

    @model_validator(mode="after")
    def _prod_guard(self):
        if self.app_env != "dev" and self.secret_key == "change-me-in-prod":
            raise ValueError("生产环境必须配置 SECRET_KEY（不得使用默认值）")
        return self

    @property
    def effective_provider(self) -> str:
        if self.force_mock:
            return "mock"
        return self.default_provider


@lru_cache
def get_settings() -> Settings:
    return Settings()
