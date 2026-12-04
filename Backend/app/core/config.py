from typing import Optional
from pydantic import ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ENVIRONMENT: str = "production"
    EXPOSE_DEV_TOKENS: bool = False
    APP_NAME: str = "Blood Donation API"
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: str = "*"

    DATABASE_URL: str = "sqlite:///./blood_donation.db"
    DONOR_DATABASE_URL: str = "sqlite:///./donors.db"
    RECEIVER_DATABASE_URL: str = "sqlite:///./receivers.db"

    SECRET_KEY: str = "change-this-secret-key-in-production"
    ADMIN_BOOTSTRAP_SECRET: Optional[str] = None
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    DONATION_COOLDOWN_DAYS: int = 90
    RATE_LIMIT_PER_MINUTE: str = "60/minute"

    # Email / SMTP Settings
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USE_TLS: bool = True
    SMTP_USERNAME: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM_EMAIL: Optional[str] = None

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, v: str, info: ValidationInfo) -> str:
        env = (info.data or {}).get("ENVIRONMENT", "production").lower()
        clean = v.strip()
        lowered = clean.lower()
        placeholder_tokens = (
            "change-this",
            "replace-with",
            "your-secret",
            "your_secret",
            "placeholder",
            "changeme",
            "example",
            "secret-key-in-production",
        )
        is_placeholder = any(token in lowered for token in placeholder_tokens)
        if env == "production" and (is_placeholder or len(clean) < 32):
            raise ValueError(
                "In production, SECRET_KEY must be a non-placeholder secret at least 32 characters long."
            )
        return clean


settings = Settings()
