"""Taking and refunding money.

The booking code talks to a PaymentProvider and never to Stripe directly, so
another provider can be added here without touching it. Guests pay on the
provider's own page: card details never reach this server.
"""

import logging
import secrets
from dataclasses import dataclass, field
from datetime import datetime
from functools import lru_cache
from typing import Protocol

import stripe

from ..config import Settings, get_settings
from ..models import Booking, Payment

log = logging.getLogger(__name__)


class PaymentError(Exception):
    """The provider refused or could not be reached."""


@dataclass(frozen=True)
class Checkout:
    session_id: str
    url: str


class PaymentProvider(Protocol):
    name: str

    def create_checkout(
        self,
        booking: Booking,
        *,
        description: str,
        success_url: str,
        cancel_url: str,
        expires_at: datetime,
    ) -> Checkout:
        """Opens a payment page for the booking's total."""
        ...

    def expire_checkout(self, session_id: str) -> None:
        """Closes a payment page so it can no longer be paid."""
        ...

    def refund(self, payment: Payment, amount: int, *, idempotency_key: str) -> None:
        """Sends `amount` cents of a payment back to the guest."""
        ...


class StripeProvider:
    """Stripe Checkout: https://docs.stripe.com/payments/checkout"""

    name = "stripe"

    def __init__(self, settings: Settings):
        assert settings.stripe_secret_key and settings.stripe_webhook_secret
        options = {}
        if settings.stripe_api_base:
            options["base_addresses"] = {"api": settings.stripe_api_base}
        self.client = stripe.StripeClient(
            settings.stripe_secret_key.get_secret_value(), max_network_retries=2, **options
        )
        self.webhook_secret = settings.stripe_webhook_secret.get_secret_value()

    def create_checkout(self, booking, *, description, success_url, cancel_url, expires_at):
        metadata = {"booking_reference": booking.reference}
        try:
            session = self.client.v1.checkout.sessions.create(
                params={
                    "mode": "payment",
                    # Cards settle at once. Slower methods could pay after the
                    # hold on the dates has run out.
                    "allowed_payment_method_types": ["card"],
                    "client_reference_id": booking.reference,
                    "customer_email": booking.email,
                    "line_items": [
                        {
                            "quantity": 1,
                            "price_data": {
                                "currency": booking.currency.lower(),
                                "unit_amount": booking.total,
                                "product_data": {"name": description},
                            },
                        }
                    ],
                    "metadata": metadata,
                    "payment_intent_data": {"metadata": metadata, "description": description},
                    "success_url": success_url,
                    "cancel_url": cancel_url,
                    "expires_at": int(expires_at.timestamp()),
                },
                # A retried request reuses the same page instead of opening two.
                options={"idempotency_key": f"checkout-{booking.reference}"},
            )
        except stripe.StripeError as error:
            raise PaymentError(str(error)) from error
        if not session.url:
            raise PaymentError("Stripe returned no payment page address")
        return Checkout(session_id=session.id, url=session.url)

    def expire_checkout(self, session_id):
        try:
            self.client.v1.checkout.sessions.expire(session_id)
        except stripe.StripeError as error:
            # Already paid or already expired: either way nothing to close.
            raise PaymentError(str(error)) from error

    def refund(self, payment, amount, *, idempotency_key):
        if not payment.payment_id:
            raise PaymentError("This payment has no Stripe payment to refund")
        try:
            self.client.v1.refunds.create(
                params={
                    "payment_intent": payment.payment_id,
                    "amount": amount,
                    "reason": "requested_by_customer",
                },
                options={"idempotency_key": idempotency_key},
            )
        except stripe.StripeError as error:
            raise PaymentError(str(error)) from error

    def read_event(self, payload: bytes, signature: str | None) -> stripe.Event:
        """Checks that a webhook call really came from Stripe and decodes it."""
        return self.client.construct_event(payload, signature, self.webhook_secret)


@dataclass
class MockProvider:
    """Stands in for Stripe on a developer's machine and in tests. It takes no
    money: its "payment page" (routers/payments.py) has a button that marks
    the booking paid. Refused in production by Settings."""

    site_url: str
    name: str = "mock"
    refunds: list[tuple[str, int]] = field(default_factory=list)
    expired: list[str] = field(default_factory=list)
    # Tests set this to make the next provider calls fail.
    fail: bool = False

    def create_checkout(self, booking, *, description, success_url, cancel_url, expires_at):
        if self.fail:
            raise PaymentError("mock provider is set to fail")
        session_id = f"mock_{secrets.token_urlsafe(18)}"
        return Checkout(
            session_id=session_id, url=f"{self.site_url}/api/dev/mock-payment/{session_id}"
        )

    def expire_checkout(self, session_id):
        self.expired.append(session_id)

    def refund(self, payment, amount, *, idempotency_key):
        if self.fail:
            raise PaymentError("mock provider is set to fail")
        log.info("Mock refund of %s cents for payment %s", amount, payment.session_id)
        self.refunds.append((payment.session_id, amount))


def get_provider(name: str | None = None) -> PaymentProvider:
    """The provider for new payments, or a named one for a refund of a
    payment taken earlier."""
    return _provider(name or get_settings().payment_provider)


@lru_cache
def _provider(name: str) -> PaymentProvider:
    settings = get_settings()
    if name == "stripe":
        return StripeProvider(settings)
    if name == "mock" and not settings.is_production:
        return MockProvider(site_url=settings.site_url)
    raise PaymentError(f"Payment provider {name!r} is not available")
