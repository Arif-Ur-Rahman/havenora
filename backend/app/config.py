"""Settings, read from environment variables or backend/.env.

Every setting is listed with its meaning in env.example.
"""

from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET_KEY = "development-only-secret-key-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "mysql+pymysql://havenora:havenora@127.0.0.1:3307/havenora"
    # Signs admin sessions and the links guests use to manage a booking.
    secret_key: SecretStr = SecretStr(DEV_SECRET_KEY)
    # Address of the website. Used for links in emails, payment redirects and
    # the check that admin requests come from the site itself.
    site_url: str = "http://localhost:3000"

    payment_provider: Literal["mock", "stripe"] = "mock"
    stripe_secret_key: SecretStr | None = None
    stripe_webhook_secret: SecretStr | None = None
    # Only for tests: point the Stripe client at stripe-mock.
    stripe_api_base: str | None = None
    # How long unpaid dates are held for a guest who is at the payment page.
    hold_minutes: int = 40

    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_security: Literal["starttls", "ssl", "none"] = "starttls"
    email_from: str = "Havenora <bookings@localhost>"
    # Receives a copy of every new booking and cancellation.
    owner_email: str | None = None

    session_hours: int = 12
    # Set when the API sits behind the website's proxy, so rate limits see the
    # visitor's address (X-Forwarded-For) rather than the proxy's.
    trust_proxy_headers: bool = False
    scheduler_enabled: bool = True
    calendar_sync_minutes: int = 30
    # Calendar feeds may only be fetched from public addresses unless this is on.
    allow_private_feed_hosts: bool = False
    docs_enabled: bool | None = None

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        self.site_url = self.site_url.rstrip("/")
        if self.hold_minutes < 36:
            # Stripe will not expire a payment page in under 30 minutes, and
            # the page must close before the hold does.
            raise ValueError("HOLD_MINUTES must be at least 36")
        if self.payment_provider == "stripe" and not (
            self.stripe_secret_key and self.stripe_webhook_secret
        ):
            raise ValueError(
                "PAYMENT_PROVIDER=stripe needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET"
            )
        if self.environment == "production":
            secret = self.secret_key.get_secret_value()
            if secret == DEV_SECRET_KEY or len(secret) < 32:
                raise ValueError("SECRET_KEY must be set to at least 32 random characters")
            if self.payment_provider == "mock":
                raise ValueError("PAYMENT_PROVIDER=mock takes no money: use stripe in production")
            if not self.site_url.startswith("https://"):
                raise ValueError("SITE_URL must be an https:// address in production")
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def site_origin(self) -> str:
        parts = urlsplit(self.site_url)
        return f"{parts.scheme}://{parts.netloc}"

    @property
    def payment_window_minutes(self) -> int:
        """The payment page closes five minutes before the hold on the dates."""
        return self.hold_minutes - 5

    @property
    def show_docs(self) -> bool:
        return self.docs_enabled if self.docs_enabled is not None else not self.is_production


@lru_cache
def get_settings() -> Settings:
    return Settings()
