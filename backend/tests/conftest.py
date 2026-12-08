"""Test set-up. The tests run against a real MySQL database (havenora_test),
because the guarantees being tested, row locks and unique keys, are MySQL's.

    docker compose up -d mysql      # from the project root
    pytest                          # from backend/
"""

import os
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

# Settings must be in place before the application is imported.
os.environ.update(
    ENVIRONMENT="test",
    DATABASE_URL=os.environ.get(
        "TEST_DATABASE_URL", "mysql+pymysql://havenora:havenora@127.0.0.1:3307/havenora_test"
    ),
    SECRET_KEY="test-secret-key-test-secret-key-test-secret-key",
    SITE_URL="http://testserver",
    PAYMENT_PROVIDER="mock",
    STRIPE_SECRET_KEY="sk_test_123",
    STRIPE_WEBHOOK_SECRET="whsec_test_secret",
    STRIPE_API_BASE=os.environ.get("STRIPE_MOCK_URL", "http://127.0.0.1:12111"),
    SMTP_HOST="",
    OWNER_EMAIL="owner@example.com",
    SCHEDULER_ENABLED="false",
    ALLOW_PRIVATE_FEED_HOSTS="true",
    TRUST_PROXY_HEADERS="false",
)

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app import ratelimit  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import Base, get_engine, get_sessionmaker  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AdminUser, Property  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.services import emails  # noqa: E402
from app.services.payments import get_provider  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent
SLUG = "havenora"
ADMIN_EMAIL = "owner@example.com"
ADMIN_PASSWORD = "correct horse battery staple"


@pytest.fixture(scope="session", autouse=True)
def database():
    """Builds the test database with the real migrations."""
    engine = get_engine()
    assert engine.url.database.endswith("_test"), "refusing to wipe a non-test database"
    with engine.begin() as connection:
        connection.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
        for table in connection.execute(text("SHOW TABLES")).scalars().all():
            connection.execute(text(f"DROP TABLE `{table}`"))
        connection.execute(text("SET FOREIGN_KEY_CHECKS = 1"))
    config = Config(str(BACKEND / "alembic.ini"))
    config.attributes["database_url"] = get_settings().database_url
    command.upgrade(config, "head")
    yield
    engine.dispose()


class Clock:
    """Lets a test move the API's idea of "now"."""

    def __init__(self):
        self.now = datetime.now(UTC).replace(microsecond=0)

    def advance(self, **delta):
        self.now += timedelta(**delta)

    def __call__(self):
        return self.now


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    """An empty database with one bookable property, before every test."""
    with get_engine().begin() as connection:
        connection.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
        for table in Base.metadata.sorted_tables:
            connection.execute(text(f"TRUNCATE TABLE `{table.name}`"))
        connection.execute(text("SET FOREIGN_KEY_CHECKS = 1"))
    with get_sessionmaker()() as db:
        db.add(
            Property(
                slug=SLUG,
                name="Havenora",
                timezone="Australia/Melbourne",
                currency="AUD",
                max_guests=8,
                check_in_time=time(15, 0),
                check_out_time=time(10, 0),
                is_bookable=True,
                base_nightly_rate=20_000,
                weekend_nightly_rate=30_000,
                cleaning_fee=15_000,
                min_nights=2,
                max_nights=28,
                min_advance_days=1,
                max_advance_days=365,
                weekly_discount_percent=10,
                monthly_discount_percent=20,
                free_cancellation_days=7,
                late_cancellation_refund_percent=50,
                arrival_details="Arrival notes for confirmed guests. The code is sent on the day.",
                ical_export_token="export-secret",
            )
        )
        db.add(AdminUser(email=ADMIN_EMAIL, password_hash=hash_password(ADMIN_PASSWORD)))
        db.commit()

    ratelimit.reset()
    provider = get_provider("mock")
    provider.refunds.clear()
    provider.expired.clear()
    provider.fail = False


@pytest.fixture
def clock(monkeypatch) -> Clock:
    clock = Clock()
    for module in ("app.routers.public", "app.routers.payments", "app.routers.admin"):
        monkeypatch.setattr(f"{module}.utcnow", clock)
    return clock


@pytest.fixture
def outbox(monkeypatch) -> list[emails.Email]:
    """Emails that would have been sent."""
    sent: list[emails.Email] = []
    monkeypatch.setattr(emails, "_deliver", sent.append)
    return sent


@pytest.fixture
def client(outbox) -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def admin(client) -> TestClient:
    """A client signed in as the owner."""
    response = client.post(
        "/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200, response.text
    return client


@pytest.fixture
def db():
    with get_sessionmaker()() as session:
        yield session


def property_today() -> date:
    from zoneinfo import ZoneInfo

    return datetime.now(ZoneInfo("Australia/Melbourne")).date()


def next_weekday(weekday: int, weeks_ahead: int = 2) -> date:
    """A date at least `weeks_ahead` weeks away that falls on a weekday
    (Monday is 0), so prices in tests do not depend on today's date."""
    start = property_today() + timedelta(weeks=weeks_ahead)
    return start + timedelta(days=(weekday - start.weekday()) % 7)


def guest(**overrides) -> dict:
    details = {
        "first_name": "Ada",
        "last_name": "Lovelace",
        "email": "ada@example.com",
        "phone": "+61 400 000 000",
        "message": "Arriving late in the evening.",
        "agree_to_terms": True,
    }
    return {**details, **overrides}


def quote(client, check_in: date, check_out: date, guests: int = 4) -> dict:
    response = client.post(
        f"/api/properties/{SLUG}/quote",
        json={"check_in": str(check_in), "check_out": str(check_out), "guests": guests},
    )
    assert response.status_code == 200, response.text
    return response.json()


def book(client, check_in: date, check_out: date, guests: int = 4, **overrides):
    """Books a stay the way the website does: quote, then submit."""
    total = overrides.pop("expected_total", None)
    if total is None:
        total = quote(client, check_in, check_out, guests)["total"]
    return client.post(
        f"/api/properties/{SLUG}/bookings",
        json={
            "check_in": str(check_in),
            "check_out": str(check_out),
            "guests": guests,
            "expected_total": total,
            **guest(**overrides),
        },
    )


def pay(client, created: dict):
    """Presses "Pay" on the stand-in payment page."""
    session_id = created["payment_url"].rsplit("/", 1)[-1]
    return client.post(f"/api/dev/mock-payment/{session_id}/pay", follow_redirects=False)


def read_booking(client, created: dict) -> dict:
    response = client.get(
        f"/api/bookings/{created['reference']}", headers={"X-Booking-Token": created["token"]}
    )
    assert response.status_code == 200, response.text
    return response.json()
