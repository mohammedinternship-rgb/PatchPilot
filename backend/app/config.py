"""PatchPilot configuration loaded from environment variables."""

from functools import lru_cache
from typing import Any, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings for PatchPilot."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Branding & App
    app_name: str = "PatchPilot API"
    app_tagline: str = "Autonomous bug-fixing with human-in-the-loop control."
    app_version: str = "1.0.0"
    environment: Literal["development", "staging", "production"] = "development"
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Database (Neon / Supabase / Local Postgres or SQLite fallback for zero-config)
    database_url: str = Field(
        default="sqlite+aiosqlite:///./patchpilot.db",
        description="Async SQLAlchemy URL. Use postgresql+asyncpg://... in production.",
    )
    auth_database_url: str = Field(
        default="sqlite+aiosqlite:///./data/auth_master.db",
        description="Central auth DB URL for users & OTP codes.",
    )
    tenant_sqlite_dir: str = "./data/tenants"

    # Authentication & Email OTP
    jwt_secret_key: str = "patchpilot-dev-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_days: int = 7
    email_provider: Literal["smtp", "resend", "brevo", "in_app", "console"] = "console"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    resend_api_key: str = ""
    brevo_api_key: str = ""
    email_from: str = "PatchPilot <noreply@patchpilot.dev>"

    # LLM Provider (100% Free-tier compatible)
    llm_provider: Literal["gemini", "groq"] = "gemini"
    google_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    # Sandbox Execution
    e2b_api_key: str = ""
    sandbox_timeout_seconds: int = 120
    max_patch_iterations: int = 3

    # GitHub Integration
    github_token: str = ""
    github_webhook_secret: str = ""
    github_mcp_command: str = ""
    github_mcp_args: str = ""

    # Postgres / Logs MCP
    postgres_mcp_command: str = ""
    postgres_mcp_args: str = ""

    # Sentry Integration
    sentry_webhook_secret: str = ""

    # Slack HITL Integration
    slack_bot_token: str = ""
    slack_signing_secret: str = ""
    slack_channel_id: str = ""
    slack_webhook_url: str = ""

    # Demo Mode
    demo_mode: bool = True

    @field_validator("environment", mode="before")
    @classmethod
    def _clean_env(cls, v: Any) -> str:
        s = str(v).strip().lower() if v is not None else ""
        return s or "development"

    @field_validator("llm_provider", mode="before")
    @classmethod
    def _clean_llm(cls, v: Any) -> str:
        s = str(v).strip().lower() if v is not None else ""
        return s or "gemini"

    @field_validator("email_provider", mode="before")
    @classmethod
    def _clean_email_provider(cls, v: Any) -> str:
        s = str(v).strip().lower() if v is not None else ""
        return s or "console"

    @field_validator("smtp_port", mode="before")
    @classmethod
    def _clean_smtp_port(cls, v: Any) -> int:
        if v is None or str(v).strip() == "":
            return 587
        return int(str(v).strip())

    @field_validator("sandbox_timeout_seconds", "max_patch_iterations", "jwt_expire_days", mode="before")
    @classmethod
    def _clean_ints(cls, v: Any, info) -> int:
        defaults = {"sandbox_timeout_seconds": 120, "max_patch_iterations": 3, "jwt_expire_days": 7}
        if v is None or str(v).strip() == "":
            return defaults[info.field_name]
        return int(str(v).strip())

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def sync_postgres_dsn(self) -> str:
        """Convert asyncpg URL to standard postgresql:// DSN for LangGraph AsyncPostgresSaver."""
        return (
            self.database_url.replace("postgresql+asyncpg://", "postgresql://")
            .replace("postgresql+psycopg://", "postgresql://")
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
