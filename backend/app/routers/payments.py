"""Where the payment provider reports what happened to a payment.

Stripe calls the webhook from its own servers, so a booking is confirmed
even if the guest closes the browser straight after paying. Stripe repeats a
call until it gets a 2xx answer and may send the same event twice, so every
handler here is safe to run again.
"""

import html
import logging

import stripe
from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db, utcnow
from ..errors import ApiError, not_found
from ..models import Payment, PaymentStatus
from ..services import emails
from ..services.bookings import (
    PaymentResult,
    policy_text,
    record_payment,
    release_unpaid,
    send_refund,
)
from ..services.payments import PaymentError, StripeProvider, get_provider

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/payments", tags=["payments"])
# The stand-in payment page. Only mounted when PAYMENT_PROVIDER=mock.
mock_router = APIRouter(prefix="/api/dev/mock-payment", include_in_schema=False)


def after_payment(db: Session, result: PaymentResult, background: BackgroundTasks) -> None:
    """Emails, and the refund when a payment arrived too late."""
    booking, prop, payment = result.booking, result.prop, result.payment
    if result.outcome == "confirmed":
        policy = policy_text(
            booking.free_cancellation_days, booking.late_cancellation_refund_percent
        )
        background.add_task(emails.send_all, emails.booking_confirmed(booking, prop, policy))
    elif result.outcome == "returned":
        messages = emails.payment_returned(booking, prop)
        if not send_refund(db, payment.id):
            messages += emails.refund_failed(booking, payment.amount)
        background.add_task(emails.send_all, messages)


async def raw_body(request: Request) -> bytes:
    return await request.body()


@router.post("/stripe/webhook", include_in_schema=False)
def stripe_webhook(
    background: BackgroundTasks,
    payload: bytes = Depends(raw_body),
    signature: str | None = Header(None, alias="Stripe-Signature"),
    db: Session = Depends(get_db),
):
    try:
        provider = get_provider("stripe")
    except (PaymentError, AssertionError) as error:
        raise not_found() from error
    assert isinstance(provider, StripeProvider)
    try:
        event = provider.read_event(payload, signature)
    except (ValueError, stripe.SignatureVerificationError) as error:
        # Not from Stripe, or the signing secret is wrong.
        raise ApiError(400, "invalid_signature", "Invalid signature") from error

    session = event.data.object
    if event.type in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        if session.payment_status == "paid":
            payment_intent = session.payment_intent
            result = record_payment(
                db,
                session_id=session.id,
                payment_id=payment_intent if isinstance(payment_intent, str) else None,
                amount=session.amount_total,
                now=utcnow(),
            )
            if result.outcome == "unknown":
                log.warning("Stripe reported a payment for an unknown session %s", session.id)
            after_payment(db, result, background)
    elif event.type in ("checkout.session.expired", "checkout.session.async_payment_failed"):
        release_unpaid(db, session_id=session.id)
    return {"received": True}


def _mock_payment(db: Session, session_id: str) -> Payment:
    payment = db.scalars(
        select(Payment).where(Payment.session_id == session_id, Payment.provider == "mock")
    ).one_or_none()
    if payment is None:
        raise not_found()
    return payment


@mock_router.get("/{session_id}", response_class=HTMLResponse)
def mock_payment_page(session_id: str, db: Session = Depends(get_db)):
    payment = _mock_payment(db, session_id)
    booking = payment.booking
    amount = html.escape(emails.format_money(payment.amount, payment.currency))
    reference = html.escape(booking.reference)
    action = f"/api/dev/mock-payment/{html.escape(session_id)}"
    done = payment.status != PaymentStatus.CREATED
    buttons = (
        "<p>This payment page is closed.</p>"
        if done
        else f"""
        <form method="post" action="{action}/pay"><button class="pay">Pay {amount}</button></form>
        <form method="post" action="{action}/cancel"><button>Go back without paying</button></form>
        """
    )
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Test payment</title>
<style>
  body {{ font: 16px/1.5 system-ui, sans-serif; background: #faf7f2; color: #2b2d31;
         display: grid; place-items: center; min-height: 100vh; margin: 0; }}
  main {{ background: #fff; border: 1px solid #e5dccd; border-radius: 16px; padding: 32px;
          max-width: 420px; margin: 16px; }}
  .tag {{ display: inline-block; background: #fdecc8; border-radius: 999px; padding: 2px 12px;
          font-size: 13px; font-weight: 600; }}
  button {{ width: 100%; margin-top: 12px; padding: 12px; border-radius: 999px; font: inherit;
            font-weight: 600; cursor: pointer; border: 1px solid #c9c2b5; background: #fff; }}
  button.pay {{ background: #9a4a2a; border-color: #9a4a2a; color: #fff; }}
</style></head>
<body><main>
  <span class="tag">Test mode</span>
  <h1>Pay for booking {reference}</h1>
  <p>This page stands in for the real payment page while developing. No card is needed
     and no money moves.</p>
  <p><strong>Total: {amount}</strong></p>
  {buttons}
</main></body></html>"""


@mock_router.post("/{session_id}/pay")
def mock_pay(session_id: str, background: BackgroundTasks, db: Session = Depends(get_db)):
    payment = _mock_payment(db, session_id)
    booking = payment.booking
    result = record_payment(
        db,
        session_id=session_id,
        payment_id=f"mock_payment_{payment.id}",
        amount=payment.amount,
        now=utcnow(),
    )
    after_payment(db, result, background)
    return RedirectResponse(f"{emails.manage_url(booking)}&paid=1", status_code=303)


@mock_router.post("/{session_id}/cancel")
def mock_cancel(session_id: str, db: Session = Depends(get_db)):
    payment = _mock_payment(db, session_id)
    return RedirectResponse(emails.manage_url(payment.booking), status_code=303)
