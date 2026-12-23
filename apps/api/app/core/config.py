from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "EventBooking API"
    database_url: str = "sqlite:///./data/eventbooking.db"
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    webhook_secret: str
    cors_origins: str = "http://localhost:5173,http://localhost:80,http://localhost"
    admin_email: str = "admin@eventticketing.local"
    admin_password: str
    seed_demo_data: bool = True

    booking_expire_minutes: int = 15
    max_pending_bookings_per_user: int = 3

    vietqr_bank_bin: str = "970436"
    vietqr_account_no: str = "0123456789"
    vietqr_account_name: str = "EVENTBOOKING"

    @field_validator("jwt_secret")
    @classmethod
    def validate_jwt_secret(cls, v: str) -> str:
        val = v.strip()
        if len(val) < 32:
            raise ValueError("JWT_SECRET must be at least 32 characters")
        lowered = val.lower()
        if any(bad in lowered for bad in ("change-me", "secret", "dev")):
            raise ValueError("JWT_SECRET must not contain placeholder text")
        return val

    @field_validator("webhook_secret")
    @classmethod
    def validate_webhook_secret(cls, v: str) -> str:
        val = v.strip()
        if len(val) < 16:
            raise ValueError("WEBHOOK_SECRET must be at least 16 characters")
        if "change-me" in val.lower():
            raise ValueError("WEBHOOK_SECRET must not contain placeholder text")
        return val

    @field_validator("admin_password")
    @classmethod
    def validate_admin_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("ADMIN_PASSWORD must be at least 8 characters")
        if v in ("Admin@123", "admin", "password", "12345678"):
            raise ValueError("ADMIN_PASSWORD must not be a weak or default password")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
