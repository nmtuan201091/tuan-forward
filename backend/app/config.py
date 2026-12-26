from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./logiai.db"
    auth_mode: str = "dev"
    oidc_issuer: str = ""
    oidc_audience: str = ""
    oidc_jwks_url: str = ""
    oidc_role_claim: str = "roles"
    oidc_admin_roles: str = "admin,administrator,logiai-admin,logistics-admin"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # None = tự quyết định: SQLite → True (dev/test tiện), PostgreSQL → False (bắt buộc chạy alembic).
    auto_create_tables: bool | None = None

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def should_auto_create_tables(self) -> bool:
        if self.auto_create_tables is not None:
            return self.auto_create_tables
        return self.database_url.startswith("sqlite")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_roles(self) -> set[str]:
        return {r.strip().lower() for r in self.oidc_admin_roles.split(",") if r.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
