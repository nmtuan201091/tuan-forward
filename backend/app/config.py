from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./logiai.db"
    auth_mode: str = "dev"
    oidc_issuer: str = ""
    oidc_audience: str = ""
    oidc_jwks_url: str = ""
    oidc_role_claim: str = "roles"
    oidc_admin_roles: str = "admin,administrator,tunforwarder-admin,logistics-admin"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # None = tự quyết định: SQLite → True (dev/test tiện), PostgreSQL → False (bắt buộc chạy alembic).
    auto_create_tables: bool | None = None
    # Lưu tệp tài liệu lô hàng: local (mặc định) hoặc s3 (S3/MinIO qua boto3)
    storage_backend: str = "local"
    storage_dir: str = "./storage"
    s3_endpoint_url: str = ""
    s3_region: str = "us-east-1"
    s3_bucket: str = "logiai"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_auto_create_bucket: bool = True
    max_upload_mb: int = 10
    # Rate limit trong bộ nhớ (cửa sổ 60 giây theo IP): mặc định & riêng cho upload tài liệu
    rate_limit_per_minute: int = 300
    rate_limit_upload_per_minute: int = 30
    rate_limit_login_per_minute: int = 10
    # Mật khẩu tài khoản demo cho chế độ dev (AUTH_MODE=dev): admin & user — đổi khi chạy nội bộ
    dev_admin_password: str = "123456"
    dev_user_password: str = "123456"
    # Traqo Ocean container tracking (https://traqocontainer.com/developer)
    # Có TRAQO_API_KEY → live; không có key hoặc TRAQO_USE_SANDBOX=true → sandbox (không cần key)
    traqo_api_key: str = ""
    traqo_base_url: str = "https://traqocontainer.com/api/v1"
    traqo_use_sandbox: bool = False
    traqo_timeout_seconds: float = 15.0
    traqo_cache_ttl_seconds: int = 600
    # OCR tài liệu: tesseract (local thật; fallback mock nếu thiếu binary/ngôn ngữ/tệp lỗi) hoặc mock
    ocr_provider: str = "tesseract"
    ocr_tesseract_cmd: str = "tesseract"
    ocr_langs: str = "vie+eng"
    ocr_tessdata_dir: str = ""
    ocr_psm: int = 3
    ocr_pdf_max_pages: int = 3
    ocr_pdf_dpi: int = 200
    ocr_timeout_seconds: int = 30
    # POC RAG: retrieval BM25 trên kho tri thức nội bộ; trả lời trích xuất hoặc LLM OpenAI-compatible (tùy chọn)
    rag_llm_base_url: str = ""
    rag_llm_api_key: str = ""
    rag_llm_model: str = ""
    rag_llm_timeout_seconds: float = 20.0
    # Kết nối Gmail: IMAP nhận chứng từ + SMTP gửi email. App Password (có 2FA) hoặc OAuth2 XOAUTH2.
    gmail_address: str = ""
    gmail_app_password: str = ""
    gmail_oauth_client_id: str = ""
    gmail_oauth_client_secret: str = ""
    gmail_oauth_refresh_token: str = ""
    gmail_imap_host: str = "imap.gmail.com"
    gmail_imap_port: int = 993
    gmail_smtp_host: str = "smtp.gmail.com"
    gmail_smtp_port: int = 465
    gmail_intake_folder: str = "INBOX"
    gmail_poll_seconds: int = 0  # 0 = tắt tự động poll; > 0 = poll mỗi N giây (tối thiểu 10)
    gmail_max_messages: int = 10
    gmail_default_shipment: str = ""
    gmail_ops_email: str = ""
    gmail_timeout_seconds: float = 20.0
    # Scheduler workflow in-process: 0 = tắt; > 0 = chạy nền mỗi N giây (tối thiểu 30).
    # Danh sách ID workflow chạy định kỳ (mặc định chỉ lwf-demdet quét cut-off/DEM-DET).
    workflow_scheduler_seconds: int = 0
    workflow_scheduler_ids: str = "lwf-demdet"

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

    @property
    def workflow_scheduler_id_list(self) -> list[str]:
        return [x.strip() for x in self.workflow_scheduler_ids.split(",") if x.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
