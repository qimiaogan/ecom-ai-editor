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
    # 注册开关：默认关闭（fail-closed）；dev 测试/试用需显式 ALLOW_REGISTRATION=true
    allow_registration: bool = False
    registration_rate_limit: int = 5  # 每个 IP 每分钟注册次数（白名单端点滥用防护）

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
    dashscope_t2i_endpoint: str = (
        "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis"
    )
    dashscope_task_endpoint: str = "https://dashscope.aliyuncs.com/api/v1/tasks"
    provider_timeout: int = 120

    # 安全护栏：批量端点上限（HANDOFF ⑥ M3 — A04 滥用）
    max_batch: int = 50                          # 单次批量最大图片数
    max_zip_bytes: int = 20 * 1024 * 1024        # 打包结果体积上限（20MB）

    # 背景素材库（bg-asset-library）：单素材体积上限（@b4 — 10MB）
    max_asset_bytes: int = 10 * 1024 * 1024
    # 上传边界（security-followup）：文件体积 + 解压后像素上限（防解压炸弹）
    max_upload_bytes: int = 20 * 1024 * 1024
    max_upload_pixels: int = 20_000_000
    # owner 严格模式：无归属记录的资源一律拒绝（prod 默认开启）
    owner_strict: bool = False

    # 用量配额（usage-quota）：免费层每日工具执行上限（A04 滥用防护，订阅计费基座）
    quota_daily: int = 100
    # 订阅计费多档：free 档沿用 quota_daily，其余档由 "pro:300,max:1000" 配置
    quota_tiers: str = "pro:300,max:1000"
    # 编辑历史保留策略：活跃表最多 N 条/人 + M 天，超限归档到 edit_history_archive
    history_max_per_user: int = 2000
    history_retention_days: int = 90
    default_plan: str = "free"
    # 服务端订阅关系 "user:plan,..."，覆盖 JWT 自述 claim；为空时走 claim（本机演示）
    user_plans: str = ""
    # 计费管理端点管理员（逗号分隔），为空 = 无人可变更（fail-closed）
    admin_users: str = ""
    # 独立管理员口令的 bcrypt hash（与 demo 演示账号隔离；生产必填）
    admin_password_hash: str = ""

    # 主体分割（sam-segmentation）：auto=尝试 rembg/SAM 失败回退；rembg=严格；corner=强制启发式
    matting_provider: str = "auto"  # auto | rembg | corner
    # 多主体后处理：整图 u2net 漏分割时，用左右重叠裁剪补回第二主体
    multi_instance_segment: bool = True

    # 生产部署时设为逗号分隔的前端域名；dev 默认 * 便于本机联调。
    cors_origins: str = "*"

    @field_validator("matting_provider")
    @classmethod
    def _validate_matting_provider(cls, v: str) -> str:
        if v not in {"auto", "rembg", "corner"}:
            raise ValueError("matting_provider 必须是 auto / rembg / corner")
        return v

    @field_validator("quota_tiers")
    @classmethod
    def _validate_quota_tiers(cls, v: str) -> str:
        for part in v.split(","):
            name, sep, value = part.partition(":")
            if not sep or not name.strip() or not value.strip().isdigit():
                raise ValueError("quota_tiers 格式应为 name:整数，逗号分隔")
        return v

    @field_validator("history_max_per_user", "history_retention_days")
    @classmethod
    def _validate_history_retention(cls, v: int) -> int:
        if v < 1:
            raise ValueError("history_max_per_user / history_retention_days 必须为正整数")
        return v

    @field_validator("user_plans")
    @classmethod
    def _validate_user_plans(cls, v: str) -> str:
        for part in filter(None, v.split(",")):
            name, sep, plan = part.partition(":")
            if not sep or not name.strip() or not plan.strip():
                raise ValueError("user_plans 格式应为 user:plan，逗号分隔")
        return v

    @model_validator(mode="after")
    def _validate_admin(self):
        if self.app_env != "dev":
            if "demo" in self.admin_set:
                raise ValueError("生产环境禁止把内置 demo 账号设为管理员")
            if self.admin_set and not self.admin_password_hash:
                raise ValueError("配置 ADMIN_USERS 时必须设置 ADMIN_PASSWORD_HASH")
        return self

    @model_validator(mode="after")
    def _validate_default_plan(self):
        limits = self.quota_limits
        if self.default_plan not in limits:
            raise ValueError("default_plan 必须存在于 quota_tiers（或为 free）")
        for plan in self.plan_assignments.values():
            if plan not in limits:
                raise ValueError(f"user_plans 引用未知套餐：{plan}")
        return self

    @model_validator(mode="after")
    def _prod_guard(self):
        if self.app_env != "dev":
            # 任务 88：生产强制严格 owner 校验；显式 OWNER_STRICT=false 也不得放宽。
            self.owner_strict = True
            if self.secret_key == "change-me-in-prod":
                raise ValueError("生产环境必须配置 SECRET_KEY（不得使用默认值）")
            if self.minio_access_key == "minioadmin" or self.minio_secret_key == "minioadmin":
                raise ValueError("生产环境必须配置 MINIO_ACCESS_KEY / MINIO_SECRET_KEY（不得使用默认值）")
            # 带凭证的请求不允许通配 Origin（浏览器与网关均无法真正约束来源）。
            if "*" in [o.strip() for o in self.cors_origins.split(",") if o.strip()]:
                raise ValueError("生产环境 CORS_ORIGINS 禁止配置 '*'，必须列出明确前端域名")
        return self

    @property
    def quota_limits(self) -> dict[str, int]:
        """套餐名 → 每日额度；free 始终取 quota_daily（兼容既有配置）。"""
        limits = {"free": self.quota_daily}
        for part in self.quota_tiers.split(","):
            name, _, value = part.partition(":")
            if name.strip():
                limits[name.strip()] = int(value)
        return limits

    @property
    def admin_set(self) -> set[str]:
        return {u.strip() for u in self.admin_users.split(",") if u.strip()}

    @property
    def plan_assignments(self) -> dict[str, str]:
        """服务端订阅关系；配置后未分配用户一律按免费档处理。"""
        out: dict[str, str] = {}
        for part in filter(None, self.user_plans.split(",")):
            name, _, plan = part.partition(":")
            out[name.strip()] = plan.strip()
        return out

    @property
    def effective_provider(self) -> str:
        if self.force_mock:
            return "mock"
        return self.default_provider


@lru_cache
def get_settings() -> Settings:
    return Settings()


def plan_limit(plan: str) -> int:
    """未知套餐一律按免费档处理，绝不放大额度。"""
    limits = get_settings().quota_limits
    return limits.get(plan, limits["free"])
