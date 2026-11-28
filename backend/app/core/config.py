"""Core Configuration for CoupleLife AI Unified Backend."""
import os
from pathlib import Path
from typing import List
from pydantic import ConfigDict, Field, model_validator
from pydantic_settings import BaseSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
INSECURE_DEFAULT_SECRET_KEY = "couplelife_super_secret_jwt_key_2026_change_in_production"
MIN_PRODUCTION_SECRET_KEY_LENGTH = 32

ENV_FILES = [
    PROJECT_ROOT / ".env",
    BACKEND_DIR / ".env",
    Path(".env"),
]


class Settings(BaseSettings):
    PROJECT_NAME: str = "CoupleLife AI"
    VERSION: str = "3.0.0"
    API_V1_PREFIX: str = "/api/v1"
    ENV: str = "development"

    # Database: Default to SQLite in data/ directory; override with PostgreSQL via DATABASE_URL
    DATABASE_URL: str = Field(
        default_factory=lambda: os.getenv(
            "DATABASE_URL",
            f"sqlite:///{PROJECT_ROOT / 'data' / 'couplelife.db'}"
        )
    )

    # Security & Tokens
    SECRET_KEY: str = os.getenv("SECRET_KEY", INSECURE_DEFAULT_SECRET_KEY)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    INTERNAL_TOKEN: str = ""
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "")

    # Cognito/BFF foundation. Disabled until the complete authentication flow
    # and a production session store are available.
    BFF_AUTH_ENABLED: bool = False
    COGNITO_REGION: str = ""
    COGNITO_USER_POOL_ID: str = ""
    COGNITO_APP_CLIENT_ID: str = ""
    COGNITO_APP_CLIENT_SECRET: str = ""
    COGNITO_HOSTED_UI_DOMAIN: str = ""
    COGNITO_ISSUER: str = ""
    OAUTH_CALLBACK_URL: str = ""
    OAUTH_LOGOUT_URL: str = ""
    OAUTH_SCOPES: str = "openid email profile"
    AUTH_SESSION_COOKIE_NAME: str = "couplelife_session"
    AUTH_SESSION_LIFETIME_SECONDS: int = Field(default=28800, gt=0, le=86400)
    AUTH_SESSION_COOKIE_SECURE: bool = False
    AUTH_SESSION_COOKIE_HTTP_ONLY: bool = True
    AUTH_SESSION_COOKIE_SAMESITE: str = "lax"
    AUTH_SESSION_COOKIE_PATH: str = "/"
    AUTH_SESSION_COOKIE_DOMAIN: str = ""
    BFF_SESSION_ENCRYPTION_KEY: str = ""
    BFF_ALLOWED_FRONTEND_ORIGINS: str = ""

    # Internal AI Service URL
    AI_SERVICE_URL: str = os.getenv("AI_SERVICE_URL", "http://127.0.0.1:8000")
    ENABLE_LOCAL_ROUTE_PROXY: bool = False
    ENABLE_PRODUCTION_ROUTE_PROXY: bool = False
    ROUTE_PROXY_TIMEOUT_SECONDS: float = Field(default=20.0, gt=0.0, le=40.0)
    ENABLE_LOCAL_ROUTE_POI_PROXY: bool = False
    ROUTE_POI_PROXY_TIMEOUT_SECONDS: float = Field(default=20.0, gt=0.0, le=120.0)
    ENABLE_LOCAL_MULTI_WAYPOINT_PROXY: bool = False
    MULTI_WAYPOINT_PROXY_TIMEOUT_SECONDS: float = Field(
        default=35.0,
        gt=0.0,
        le=40.0,
    )
    ENABLE_LOCAL_ITINERARY_REFINE_PROXY: bool = False
    ITINERARY_REFINE_PROXY_TIMEOUT_SECONDS: float = Field(
        default=35.0,
        gt=0.0,
        le=60.0,
    )


    # AI Configuration (Gemini API)
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", os.getenv("LLM_API_KEY", ""))
    GEMINI_MODEL: str = os.getenv("LLM_MODEL", os.getenv("GEMINI_MODEL", "gemini-3.8-flash"))
    GEMINI_FALLBACK_MODELS: List[str] = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-flash-latest"]


    # Routing Configuration
    ORS_API_KEY: str = os.getenv("ORS_API_KEY", "")

    # Embedding Configuration
    EMBED_PROVIDER: str = os.getenv("EMBED_PROVIDER", "mock")
    EMBED_MODEL: str = os.getenv("EMBED_MODEL", "BAAI/bge-m3")
    EMBED_DIM: int = int(os.getenv("EMBED_DIM", "1024"))

    # Route POI corridor & ranking configuration
    DEFAULT_ROUTE_CORRIDOR_RADIUS_METERS: float = 1500.0
    MAX_ROUTE_CORRIDOR_RADIUS_METERS: float = 50000.0
    ROUTE_POI_DEFAULT_LIMIT: int = 50

    # SMTP / Email Configuration for OTP & Password Recovery
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", os.getenv("GMAIL_APP_PASSWORD", ""))
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "CoupleLife AI")
    SMTP_TLS: bool = os.getenv("SMTP_TLS", "true").lower() in ("true", "1", "yes")
    SMTP_SSL: bool = os.getenv("SMTP_SSL", "false").lower() in ("true", "1", "yes")


    @model_validator(mode="after")
    def validate_production_secret_key(self):
        """Reject the development fallback when running in production."""
        environment = self.ENV.strip().casefold()
        if environment in {"production", "prod"}:
            secret_key = self.SECRET_KEY.strip()
            if (
                not secret_key
                or secret_key == INSECURE_DEFAULT_SECRET_KEY
                or len(secret_key) < MIN_PRODUCTION_SECRET_KEY_LENGTH
                or len(set(secret_key)) < 8
            ):
                raise ValueError(
                    "SECRET_KEY must be explicitly configured with at least "
                    f"{MIN_PRODUCTION_SECRET_KEY_LENGTH} characters in production."
                )
        return self

    @model_validator(mode="after")
    def validate_bff_configuration(self):
        """Require server-only BFF settings when BFF auth is enabled in prod."""
        environment = self.ENV.strip().casefold()
        if self.BFF_AUTH_ENABLED and environment in {"production", "prod"}:
            required = {
                "COGNITO_REGION": self.COGNITO_REGION,
                "COGNITO_USER_POOL_ID": self.COGNITO_USER_POOL_ID,
                "COGNITO_APP_CLIENT_ID": self.COGNITO_APP_CLIENT_ID,
                "COGNITO_APP_CLIENT_SECRET": self.COGNITO_APP_CLIENT_SECRET,
                "COGNITO_ISSUER": self.COGNITO_ISSUER,
                "OAUTH_CALLBACK_URL": self.OAUTH_CALLBACK_URL,
                "OAUTH_LOGOUT_URL": self.OAUTH_LOGOUT_URL,
                "BFF_SESSION_ENCRYPTION_KEY": self.BFF_SESSION_ENCRYPTION_KEY,
            }
            missing = [name for name, value in required.items() if not value.strip()]
            if missing:
                raise ValueError(
                    "BFF authentication requires explicit production configuration: "
                    + ", ".join(missing)
                )
            if not self.AUTH_SESSION_COOKIE_SECURE:
                raise ValueError("BFF authentication requires secure session cookies in production.")
            if not self.AUTH_SESSION_COOKIE_HTTP_ONLY:
                raise ValueError("BFF authentication requires HttpOnly session cookies.")
            if self.AUTH_SESSION_COOKIE_SAMESITE.strip().casefold() not in {"lax", "strict", "none"}:
                raise ValueError("AUTH_SESSION_COOKIE_SAMESITE must be lax, strict, or none.")
        return self

    model_config = ConfigDict(
        env_file=[str(p) for p in [PROJECT_ROOT / ".env", BACKEND_DIR / ".env", Path(".env")]],
        extra="ignore",
    )


settings = Settings()
