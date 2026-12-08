"""Stripe: the webhook that confirms bookings, and the calls made to Stripe.

The calls run against stripe-mock, Stripe's own stand-in server, which
rejects any request the real API would reject for its shape. Start it with
`docker compose --profile test up -d`; without it those tests are skipped.
"""

import json
import socket
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

import pytest
import stripe
from sqlalchemy import select, update

from app.config import get_settings
from app.models import Booking, BookingStatus, Payment, PaymentStatus
from app.services.payments import PaymentError, get_provider

from .conftest import book, next_weekday, read_booking

MONDAY = 0
WEBHOOK = "/api/payments/stripe/webhook"


def stripe_booking(client, db, session_id="cs_test_booking") -> dict:
    """A held booking whose payment page is on Stripe."""
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    db.execute(update(Payment).values(provider="stripe", session_id=session_id))
    db.commit()
    return created


def send_event(client, event_type: str, session: dict, secret: str | None = None):
    payload = json.dumps(
        {
            "id": "evt_test_1",
            "object": "event",
            "api_version": stripe.api_version,
            "type": event_type,
            "data": {"object": {"object": "checkout.session", **session}},
        }
    )
    timestamp = int(time.time())
    secret = secret or get_settings().stripe_webhook_secret.get_secret_value()
    signature = stripe.WebhookSignature._compute_signature(f"{timestamp}.{payload}", secret)
    return client.post(
        WEBHOOK,
        content=payload,
        headers={
            "Stripe-Signature": f"t={timestamp},v1={signature}",
            "Content-Type": "application/json",
        },
    )


def paid_session(session_id="cs_test_booking", amount=55_000) -> dict:
    return {
        "id": session_id,
        "payment_status": "paid",
        "payment_intent": "pi_test_123",
        "amount_total": amount,
    }


def test_a_paid_checkout_confirms_the_booking(client, db, outbox):
    created = stripe_booking(client, db)
    response = send_event(client, "checkout.session.completed", paid_session())
    assert response.status_code == 200, response.text

    assert read_booking(client, created)["status"] == "confirmed"
    payment = db.scalars(select(Payment)).one()
    assert payment.status == PaymentStatus.PAID
    assert payment.payment_id == "pi_test_123"
    assert [email.to for email in outbox] == ["ada@example.com", "owner@example.com"]

    # Stripe may deliver the same event again.
    assert send_event(client, "checkout.session.completed", paid_session()).status_code == 200
    assert len(outbox) == 2


def test_an_event_without_a_valid_signature_is_refused(client, db):
    created = stripe_booking(client, db)
    forged = send_event(client, "checkout.session.completed", paid_session(), secret="whsec_wrong")
    assert forged.status_code == 400
    unsigned = client.post(WEBHOOK, content=b"{}", headers={"Content-Type": "application/json"})
    assert unsigned.status_code == 400
    assert read_booking(client, created)["status"] == "pending"


def test_an_unpaid_checkout_does_not_confirm(client, db):
    created = stripe_booking(client, db)
    session = {**paid_session(), "payment_status": "unpaid"}
    assert send_event(client, "checkout.session.completed", session).status_code == 200
    assert read_booking(client, created)["status"] == "pending"


def test_an_expired_checkout_releases_the_dates(client, db):
    created = stripe_booking(client, db)
    response = send_event(client, "checkout.session.expired", {"id": "cs_test_booking"})
    assert response.status_code == 200
    assert read_booking(client, created)["status"] == "expired"
    monday = next_weekday(MONDAY)
    assert (
        book(client, monday, monday + timedelta(days=2), email="bob@example.com").status_code == 201
    )


def test_events_for_other_payments_are_acknowledged_and_ignored(client, db):
    stripe_booking(client, db)
    response = send_event(
        client, "checkout.session.completed", paid_session("cs_test_someone_else")
    )
    assert response.status_code == 200
    assert db.scalars(select(Booking.status)).one() == BookingStatus.PENDING
    assert send_event(client, "customer.created", {"id": "cus_123"}).status_code == 200


# --- Calls to Stripe, checked by stripe-mock ---------------------------------


def stripe_mock_running() -> bool:
    address = urlsplit(get_settings().stripe_api_base)
    try:
        with socket.create_connection((address.hostname, address.port), timeout=1):
            return True
    except OSError:
        return False


needs_stripe_mock = pytest.mark.skipif(
    not stripe_mock_running(), reason="stripe-mock is not running"
)


@needs_stripe_mock
def test_opening_a_checkout_sends_a_request_stripe_accepts(client, db):
    stripe_booking(client, db)
    booking = db.scalars(select(Booking)).one()
    checkout = get_provider("stripe").create_checkout(
        booking,
        description="Havenora: Mon 4 Jan 2027 to Wed 6 Jan 2027, 2 nights",
        success_url="https://example.com/booking?ref=HVN-TEST&token=abc&paid=1",
        cancel_url="https://example.com/booking?ref=HVN-TEST&token=abc",
        expires_at=datetime.now(UTC) + timedelta(minutes=35),
    )
    assert checkout.session_id.startswith("cs_")
    assert checkout.url.startswith("https://")


@needs_stripe_mock
def test_refunding_and_closing_send_requests_stripe_accepts(client, db):
    stripe_booking(client, db)
    payment = db.scalars(select(Payment)).one()
    provider = get_provider("stripe")

    payment.payment_id = "pi_test_123"
    provider.refund(payment, 20_000, idempotency_key="refund-test-1")
    provider.expire_checkout(payment.session_id)

    payment.payment_id = None
    with pytest.raises(PaymentError):
        provider.refund(payment, 20_000, idempotency_key="refund-test-2")
