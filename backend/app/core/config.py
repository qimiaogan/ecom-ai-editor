"""全局配置（pydantic-settings）。

设计原则：所有外部依赖（PG/Redis/MinIO/模型）均为「可选」——mock 模式下
应用可启动、全链路可跑通，满足契约对「离线可验证」的要求。
"""
from __future__ import annotations

from functools import lru_cache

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

    @property
    def effective_provider(self) -> str:
        if self.force_mock:
            return "mock"
        return self.default_provider


@lru_cache
def get_settings() -> Settings:
    return Settings()
