from functools import lru_cache
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "EventBooking API"
    environment: str = "development"
    database_url: str = "sqlite:///./data/eventbooking.db"
    db_host: str | None = None
    db_port: int = 3306
    db_user: str | None = None
    db_password: str | None = None
    db_name: str | None = None

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    webhook_secret: str
    webhook_tolerance_seconds: int = 300
    rate_limit_auth_per_minute: int = 20

    cors_origins: str = "http://localhost:5173,http://localhost:80,http://localhost"
    admin_email: str = "admin@eventticketing.local"
    admin_password: str
    seed_demo_data: bool = False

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

    @field_validator(
        "jwt_expire_minutes",
        "booking_expire_minutes",
        "max_pending_bookings_per_user",
        "webhook_tolerance_seconds",
        "rate_limit_auth_per_minute",
    )
    @classmethod
    def validate_positive_int(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("Configuration value must be greater than 0")
        return v

    @field_validator("vietqr_bank_bin")
    @classmethod
    def validate_vietqr_bin(cls, v: str) -> str:
        val = v.strip()
        if not val.isdigit() or len(val) != 6:
            raise ValueError("VIETQR_BANK_BIN must be a 6-digit bank BIN")
        return val

    @field_validator("vietqr_account_no")
    @classmethod
    def validate_vietqr_account(cls, v: str) -> str:
        val = v.strip()
        if not val:
            raise ValueError("VIETQR_ACCOUNT_NO must not be empty")
        return val

    @model_validator(mode="after")
    def validate_production_vietqr(self):
        if self.environment.strip().lower() == "production":
            if self.vietqr_account_no == "0123456789" or self.vietqr_account_name.strip() == "EVENTBOOKING":
                raise ValueError("Production environment must not use sample VietQR account defaults")
        return self

    @property
    def resolved_database_url(self) -> str | URL:
        if self.db_host and self.db_user and self.db_name:
            return URL.create(
                drivername="mysql+pymysql",
                username=self.db_user,
                password=self.db_password,
                host=self.db_host,
                port=self.db_port,
                database=self.db_name,
            )
        return self.database_url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
