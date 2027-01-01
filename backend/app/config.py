from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Môi trường chạy: development | test | production. Production bắt buộc OIDC + không seed demo.
    app_env: str = "development"
    # Tách cờ seed dữ liệu mẫu/tài khoản demo khỏi môi trường. None = bật ở dev/test, tắt ở production.
    seed_sample_data: bool | None = None
    database_url: str = "sqlite:///./logiai.db"
    auth_mode: str = "dev"
    oidc_issuer: str = ""
    oidc_audience: str = ""
    oidc_jwks_url: str = ""
    oidc_role_claim: str = "roles"
    oidc_admin_roles: str = "admin,administrator,tunforwarder-admin,logistics-admin"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # Tài liệu API (/docs, /redoc, /openapi.json): tự bật ở dev/test, TẮT ở production trừ khi bật rõ ràng
    enable_api_docs: bool = False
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
    # Gửi tệp/ảnh trong chat nội bộ: TẮT mặc định (chỉ chat chữ + nhắc deadline) để tránh phình storage.
    # Bật lại bằng CHAT_ATTACHMENTS_ENABLED=true nếu cần.
    chat_attachments_enabled: bool = False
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
    traqo_cache_max_entries: int = 500
    traqo_user_rate_per_minute: int = 60
    traqo_global_rate_per_minute: int = 120
    traqo_cache_prefix: str = "traqo:cache:"
    # OCR tài liệu: tesseract (local thật; fallback mock nếu thiếu binary/ngôn ngữ/tệp lỗi) hoặc mock
    ocr_provider: str = "tesseract"
    ocr_tesseract_cmd: str = "tesseract"
    ocr_langs: str = "vie+eng"
    ocr_tessdata_dir: str = ""
    ocr_psm: int = 3
    ocr_pdf_max_pages: int = 3
    ocr_pdf_dpi: int = 200
    ocr_pdf_max_dimension: int = 2400  # giới hạn cạnh dài (px) khi render PDF scan để tránh ảnh quá lớn
    ocr_timeout_seconds: int = 30
    # POC RAG: retrieval BM25 trên kho tri thức nội bộ; trả lời trích xuất hoặc LLM OpenAI-compatible (tùy chọn)
    rag_llm_base_url: str = ""
    rag_llm_api_key: str = ""
    rag_llm_model: str = ""
    rag_llm_timeout_seconds: float = 20.0
    # RAG nâng cao: hybrid BM25 + vector (embedding local hash hoặc OpenAI-compatible /embeddings)
    rag_embedding_provider: str = "hash"  # hash | openai
    rag_embedding_dim: int = 256
    rag_embedding_weight: float = 0.35
    rag_embedding_base_url: str = ""
    rag_embedding_api_key: str = ""
    rag_embedding_model: str = ""
    rag_embedding_timeout_seconds: float = 20.0
    # File JSON chứa các mã HS nhập từ ECUS (rỗng → backend/knowledge/ecus_hs.json)
    rag_ecus_file: str = ""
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
    workflow_scheduler_ids: str = "lwf-demdet,lwf-quote-expiring"
    # Outbox sự kiện workflow: 0 = dispatch sau request + lúc startup; >0 chạy nền mỗi N giây (tối thiểu 5)
    outbox_dispatch_seconds: int = 0
    outbox_batch_size: int = 100
    outbox_max_attempts: int = 5
    # Redis pub/sub cho SSE multi-worker (rỗng = in-memory broker)
    redis_url: str = ""
    redis_notifications_channel: str = "tunforwarder:notifications"
    # Backup tự động (JSON + storage local); 0 = tắt
    backup_dir: str = "./backups"
    backup_interval_seconds: int = 0
    backup_retain: int = 10
    gmail_allow_dev_auth: bool = False  # Gmail thật bị chặn mặc định ở AUTH_MODE=dev (token demo dễ đoán); bật true chỉ khi chạy local
    gmail_allowed_senders: str = ""  # danh sách email/domain cho phép (vd a@x.com,@khach.vn); rỗng = chỉ email có trong Danh bạ
    # Nhà cung cấp email: gmail (mặc định) hoặc outlook (Microsoft 365/Outlook.com - OAuth2 bắt buộc)
    mail_provider: str = "gmail"  # gmail | outlook (dùng cho các endpoint /email/* nếu gọi không chỉ định provider)
    mail_send_provider: str = ""  # provider cho workflow action send_email (rỗng = gmail nếu cấu hình, không thì outlook)
    # Outlook / Microsoft 365 (OAuth2 XOAUTH2; không còn App Password/basic auth cho IMAP/SMTP)
    outlook_address: str = ""
    outlook_oauth_client_id: str = ""
    outlook_oauth_client_secret: str = ""
    outlook_oauth_refresh_token: str = ""
    outlook_tenant: str = "common"  # common | consumers | <tenant-id>
    outlook_imap_host: str = "outlook.office365.com"
    outlook_imap_port: int = 993
    outlook_smtp_host: str = "smtp.office365.com"
    outlook_smtp_port: int = 587
    outlook_intake_folder: str = "INBOX"
    outlook_poll_seconds: int = 0
    outlook_max_messages: int = 10
    outlook_default_shipment: str = ""
    outlook_ops_email: str = ""
    outlook_allowed_senders: str = ""
    outlook_allow_dev_auth: bool = False
    outlook_timeout_seconds: float = 20.0

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def should_auto_create_tables(self) -> bool:
        if self.auto_create_tables is not None:
            return self.auto_create_tables
        return self.database_url.startswith("sqlite")

    @property
    def environment(self) -> str:
        return (self.app_env or "development").strip().lower()

    @property
    def is_production(self) -> bool:
        return self.environment in {"production", "prod"}

    @property
    def should_seed_sample_data(self) -> bool:
        if self.seed_sample_data is not None:
            return bool(self.seed_sample_data)
        return not self.is_production

    def validate_runtime_config(self) -> None:
        """Chặn cấu hình nguy hiểm ở production: dev-auth hoặc bật seed dữ liệu mẫu."""
        env = self.environment
        if env not in {"development", "dev", "test", "production", "prod"}:
            raise RuntimeError(
                f"APP_ENV không hợp lệ: {self.app_env!r}. Chỉ chấp nhận development, test, production."
            )
        if not self.is_production:
            return
        if (self.auth_mode or "").strip().lower() != "oidc":
            raise RuntimeError(
                "APP_ENV=production yêu cầu AUTH_MODE=oidc. Không được dùng dev-auth "
                "(token dev-admin/dev-staff/dev-{id} cố định) trong production."
            )
        if not (self.oidc_issuer or "").strip():
            raise RuntimeError("APP_ENV=production yêu cầu cấu hình OIDC_ISSUER.")
        if not (self.oidc_audience or "").strip():
            raise RuntimeError("APP_ENV=production yêu cầu cấu hình OIDC_AUDIENCE.")
        if self.seed_sample_data is True:
            raise RuntimeError(
                "APP_ENV=production không được bật SEED_SAMPLE_DATA=true (tài khoản demo/dữ liệu mẫu)."
            )
        origins = self.cors_origin_list
        if not origins:
            raise RuntimeError("APP_ENV=production yêu cầu CORS_ORIGINS là domain HTTPS thật.")
        if any(o == "*" or "localhost" in o.lower() or "127.0.0.1" in o for o in origins):
            raise RuntimeError("APP_ENV=production không cho phép CORS_ORIGINS='*' hoặc localhost/127.0.0.1.")
        if any(not o.lower().startswith("https://") for o in origins):
            raise RuntimeError("APP_ENV=production yêu cầu CORS_ORIGINS dùng https://.")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_roles(self) -> set[str]:
        return {r.strip().lower() for r in self.oidc_admin_roles.split(",") if r.strip()}

    @property
    def workflow_scheduler_id_list(self) -> list[str]:
        return [x.strip() for x in self.workflow_scheduler_ids.split(",") if x.strip()]

    @property
    def ecus_hs_path(self) -> Path:
        raw = (self.rag_ecus_file or "").strip()
        if raw:
            return Path(raw)
        return Path(__file__).resolve().parent.parent / "knowledge" / "ecus_hs.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
