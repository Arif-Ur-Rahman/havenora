"""Creating, paying for and cancelling bookings.

How a double booking is prevented
---------------------------------
Every change to a property's calendar first locks that property's row
(lock_property). Whoever holds the lock is the only one checking or changing
the calendar, so "are these dates free?" and "take them" cannot be interleaved
with another guest's request. As a second line of defence each held night is
a row in booking_nights, whose primary key makes the database itself refuse a
night that is already taken.

The life of a booking
---------------------
create_booking   -> PENDING: the dates are held while the guest pays.
record_payment   -> CONFIRMED, when the payment provider reports the payment.
expire_stale_holds -> EXPIRED, when the hold runs out unpaid.
cancel_booking   -> CANCELLED, with a refund under the booking's terms.

Calls to the payment provider are made outside the lock and after the
database has been committed, so a slow provider never blocks other guests and
a failed refund is left visible as "refund pending" rather than lost.
"""

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..errors import ApiError, not_found
from ..models import Booking, BookingNight, BookingStatus, Payment, PaymentStatus, Property
from ..security import booking_token, new_reference, new_salt, verify_booking_token
from . import emails
from .availability import check_stay, occupied_nights, property_today
from .payments import PaymentError, get_provider
from .pricing import Quote, each_night, percent_of

log = logging.getLogger(__name__)

PAID_STATUSES = (PaymentStatus.PAID, PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED)


def get_property(db: Session, slug: str) -> Property:
    prop = db.scalars(select(Property).where(Property.slug == slug)).one_or_none()
    if prop is None:
        raise not_found("Property not found")
    return prop


def lock_property(
    db: Session, *, slug: str | None = None, property_id: int | None = None
) -> Property:
    """Locks a property's row until the transaction ends, and returns it
    freshly read. Hold this for any change to the property's calendar."""
    statement = select(Property).with_for_update().execution_options(populate_existing=True)
    if slug is not None:
        statement = statement.where(Property.slug == slug)
    else:
        statement = statement.where(Property.id == property_id)
    prop = db.scalars(statement).one_or_none()
    if prop is None:
        raise not_found("Property not found")
    return prop


def _reload(db: Session, model, row_id: int):
    """Reads a row again, replacing any copy the session read before the lock."""
    return db.scalars(
        select(model).where(model.id == row_id).execution_options(populate_existing=True)
    ).one()


def _take_nights(db: Session, booking: Booking) -> None:
    db.execute(
        insert(BookingNight),
        [
            {"property_id": booking.property_id, "night": night, "booking_id": booking.id}
            for night in each_night(booking.check_in, booking.check_out)
        ],
    )


def _release_nights(db: Session, booking: Booking) -> None:
    db.execute(delete(BookingNight).where(BookingNight.booking_id == booking.id))


def _close_unpaid(db: Session, booking: Booking, status: BookingStatus) -> list[Payment]:
    """Ends an unpaid booking and frees its dates. Returns the payment pages
    left open, for close_checkouts() once the change is committed."""
    booking.status = status
    booking.hold_expires_at = None
    _release_nights(db, booking)
    open_pages = [p for p in booking.payments if p.status == PaymentStatus.CREATED]
    for payment in open_pages:
        payment.status = PaymentStatus.EXPIRED
    return open_pages


def close_checkouts(payments: list[Payment]) -> None:
    """Asks the provider to close payment pages that should no longer be paid.
    Best effort: a page that stays open is caught by record_payment()."""
    for payment in payments:
        try:
            get_provider(payment.provider).expire_checkout(payment.session_id)
        except PaymentError as error:
            log.info("Could not close payment page %s: %s", payment.session_id, error)


def expire_stale_holds(db: Session, prop: Property, now: datetime) -> int:
    """Releases unpaid bookings whose hold has run out. Needs the property lock."""
    stale = db.scalars(
        select(Booking).where(
            Booking.property_id == prop.id,
            Booking.status == BookingStatus.PENDING,
            Booking.hold_expires_at <= now,
        )
    ).all()
    for booking in stale:
        # The provider closes the payment page by itself before the hold ends.
        _close_unpaid(db, booking, BookingStatus.EXPIRED)
    return len(stale)


def _describe(booking: Booking, prop: Property) -> str:
    nights = booking.night_count
    return (
        f"{prop.name}: {emails.format_date(booking.check_in)} to "
        f"{emails.format_date(booking.check_out)}, {nights} night{'s' if nights != 1 else ''}"
    )


def _unused_reference(db: Session) -> str:
    for _ in range(10):
        reference = new_reference()
        if db.scalar(select(Booking.id).where(Booking.reference == reference)) is None:
            return reference
    raise RuntimeError("Could not find an unused booking reference")


@dataclass(frozen=True)
class NewBooking:
    check_in: date
    check_out: date
    guests: int
    first_name: str
    last_name: str
    email: str
    phone: str
    message: str | None
    # The total the guest was shown. The booking is refused if the price has
    # changed since, so nobody pays an amount they did not agree to.
    expected_total: int


def create_booking(db: Session, slug: str, data: NewBooking, now: datetime) -> Booking:
    """Holds the dates and opens a payment page. The booking is PENDING until
    the provider reports the payment."""
    settings = get_settings()
    prop = lock_property(db, slug=slug)
    expire_stale_holds(db, prop, now)

    # A guest who comes back from the payment page and submits again would be
    # blocked by their own hold. Their earlier unpaid attempt gives way.
    superseded: list[Payment] = []
    own_holds = db.scalars(
        select(Booking).where(
            Booking.property_id == prop.id,
            Booking.status == BookingStatus.PENDING,
            Booking.email == data.email,
            Booking.check_in < data.check_out,
            Booking.check_out > data.check_in,
        )
    ).all()
    for earlier in own_holds:
        superseded += _close_unpaid(db, earlier, BookingStatus.EXPIRED)
    db.flush()

    try:
        quote: Quote = check_stay(db, prop, data.check_in, data.check_out, data.guests, now)
        if quote.total != data.expected_total:
            raise ApiError(
                409,
                "price_changed",
                "The price for these dates has changed. Please review the new total.",
                total=quote.total,
            )
    except ApiError:
        # Nothing is kept from a refused request, including the lock.
        db.rollback()
        raise

    booking = Booking(
        reference=_unused_reference(db),
        property_id=prop.id,
        status=BookingStatus.PENDING,
        check_in=data.check_in,
        check_out=data.check_out,
        guests=data.guests,
        first_name=data.first_name,
        last_name=data.last_name,
        email=data.email,
        phone=data.phone,
        message=data.message,
        currency=quote.currency,
        nightly_total=quote.nightly_total,
        discount=quote.discount,
        discount_label=quote.discount_label,
        cleaning_fee=quote.cleaning_fee,
        total=quote.total,
        nightly_rates=[{"date": n.night.isoformat(), "rate": n.rate} for n in quote.nights],
        free_cancellation_days=prop.free_cancellation_days,
        late_cancellation_refund_percent=prop.late_cancellation_refund_percent,
        token_salt=new_salt(),
        hold_expires_at=now + timedelta(minutes=settings.hold_minutes),
    )
    db.add(booking)
    try:
        db.flush()
        _take_nights(db, booking)
        db.commit()
    except IntegrityError as error:
        # The database refused a night that is already taken.
        db.rollback()
        raise ApiError(409, "unavailable", "Those dates are no longer available.") from error

    # The dates are now held and the lock is released. Everything from here
    # talks to the payment provider.
    close_checkouts(superseded)
    provider = get_provider()
    manage = emails.manage_url(booking)
    try:
        checkout = provider.create_checkout(
            booking,
            description=_describe(booking, prop),
            success_url=f"{manage}&paid=1",
            cancel_url=manage,
            expires_at=now + timedelta(minutes=settings.payment_window_minutes),
        )
    except PaymentError as error:
        log.error("Could not open a payment page for %s: %s", booking.reference, error)
        lock_property(db, property_id=prop.id)
        _close_unpaid(db, _reload(db, Booking, booking.id), BookingStatus.EXPIRED)
        db.commit()
        raise ApiError(
            502,
            "payment_unavailable",
            "We could not start the payment. Please try again in a moment.",
        ) from error

    db.add(
        Payment(
            booking_id=booking.id,
            provider=provider.name,
            session_id=checkout.session_id,
            checkout_url=checkout.url,
            amount=booking.total,
            currency=booking.currency,
            status=PaymentStatus.CREATED,
        )
    )
    db.commit()
    db.refresh(booking)
    return booking


@dataclass
class PaymentResult:
    # confirmed: the booking is now paid for and confirmed.
    # already_done: this payment was recorded before (providers repeat calls).
    # returned: paid too late, the dates had gone; the money is being sent back.
    # unknown: not a payment this system started.
    outcome: str
    booking: Booking | None = None
    prop: Property | None = None
    payment: Payment | None = None


def record_payment(
    db: Session, *, session_id: str, payment_id: str | None, amount: int | None, now: datetime
) -> PaymentResult:
    """Called when the provider reports that a payment page has been paid."""
    payment = db.scalars(select(Payment).where(Payment.session_id == session_id)).one_or_none()
    if payment is None:
        return PaymentResult("unknown")

    property_id = db.scalars(
        select(Booking.property_id).where(Booking.id == payment.booking_id)
    ).one()
    prop = lock_property(db, property_id=property_id)
    payment = _reload(db, Payment, payment.id)
    booking = _reload(db, Booking, payment.booking_id)

    if payment.status in PAID_STATUSES:
        return PaymentResult("already_done", booking, prop, payment)

    if amount is not None and amount != payment.amount:
        log.error(
            "Payment %s for %s was %s cents, expected %s",
            session_id,
            booking.reference,
            amount,
            payment.amount,
        )
        payment.amount = amount
    payment.payment_id = payment_id

    has_dates = booking.status == BookingStatus.PENDING
    if booking.status == BookingStatus.EXPIRED:
        # Paid after the hold ran out. Honour it if nobody else has the dates.
        expire_stale_holds(db, prop, now)
        still_free = booking.check_in >= property_today(prop, now) and not occupied_nights(
            db, prop.id, booking.check_in, booking.check_out, now
        )
        if still_free:
            _take_nights(db, booking)
            has_dates = True

    if has_dates:
        payment.status = PaymentStatus.PAID
        booking.status = BookingStatus.CONFIRMED
        booking.confirmed_at = now
        booking.hold_expires_at = None
        db.commit()
        return PaymentResult("confirmed", booking, prop, payment)

    payment.status = PaymentStatus.REFUND_PENDING
    payment.refund_due = payment.amount
    booking.refund_amount = payment.amount
    db.commit()
    return PaymentResult("returned", booking, prop, payment)


def release_unpaid(db: Session, *, session_id: str) -> None:
    """Called when the provider reports that a payment page closed unpaid."""
    payment = db.scalars(select(Payment).where(Payment.session_id == session_id)).one_or_none()
    if payment is None:
        return
    property_id = db.scalars(
        select(Booking.property_id).where(Booking.id == payment.booking_id)
    ).one()
    lock_property(db, property_id=property_id)
    booking = _reload(db, Booking, payment.booking_id)
    if booking.status == BookingStatus.PENDING:
        _close_unpaid(db, booking, BookingStatus.EXPIRED)
    db.commit()


def send_refund(db: Session, payment_id: int) -> bool:
    """Sends whatever refund a payment is still owed. Safe to call again
    after a failure: the provider is told which refund this is, so it is
    never sent twice."""
    payment = db.scalars(
        select(Payment)
        .where(Payment.id == payment_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).one()
    if payment.status != PaymentStatus.REFUND_PENDING or payment.refund_due <= 0:
        db.commit()
        return True
    amount = payment.refund_due
    try:
        get_provider(payment.provider).refund(
            payment,
            amount,
            idempotency_key=f"refund-{payment.id}-{payment.refunded_amount}-{amount}",
        )
    except PaymentError as error:
        log.error("Refund of %s cents for payment %s failed: %s", amount, payment.id, error)
        db.rollback()
        return False
    payment.refunded_amount += amount
    payment.refund_due = 0
    payment.status = PaymentStatus.REFUNDED
    db.commit()
    return True


# --- Cancellation -----------------------------------------------------------


def policy_text(free_days: int, late_percent: int) -> str:
    """The cancellation terms as one or two sentences for the guest."""
    if late_percent >= 100:
        return "Cancel any time before check-in for a full refund."
    if free_days <= 0:
        if late_percent > 0:
            return f"{late_percent}% of the total is refunded if you cancel before check-in."
        return "This booking is non-refundable."
    days = f"{free_days} day{'s' if free_days != 1 else ''}"
    after = (
        f"{late_percent}% of the total is refunded if you cancel before check-in"
        if late_percent > 0
        else "the booking is non-refundable"
    )
    return f"Free cancellation up to {days} before check-in. After that, {after}."


def check_in_moment(prop: Property, booking: Booking) -> datetime:
    return datetime.combine(booking.check_in, prop.check_in_time, tzinfo=ZoneInfo(prop.timezone))


def refundable_amount(booking: Booking) -> int:
    """What the guest has paid and not yet been refunded."""
    payment = booking.payment
    if payment is None or payment.status not in PAID_STATUSES:
        return 0
    return payment.amount - payment.refunded_amount - payment.refund_due


@dataclass(frozen=True)
class CancellationTerms:
    can_cancel: bool
    # Refund if the guest cancels right now.
    refund: int
    # Last moment for a full refund. None when the terms have no free period.
    free_until: datetime | None


def cancellation_terms(prop: Property, booking: Booking, now: datetime) -> CancellationTerms:
    starts = check_in_moment(prop, booking)
    free_until = (
        starts - timedelta(days=booking.free_cancellation_days)
        if booking.free_cancellation_days > 0
        else None
    )
    if booking.status != BookingStatus.CONFIRMED or now >= starts:
        return CancellationTerms(False, 0, free_until)
    if free_until is not None and now <= free_until:
        refund = booking.total
    else:
        refund = percent_of(booking.total, booking.late_cancellation_refund_percent)
    return CancellationTerms(True, min(refund, refundable_amount(booking)), free_until)


@dataclass
class CancelResult:
    booking: Booking
    prop: Property
    # False when a refund is owed but the provider did not accept it yet.
    refund_sent: bool
    # False when only an unpaid hold was released: nobody needs an email.
    was_confirmed: bool


def cancel_booking(
    db: Session,
    booking_id: int,
    *,
    by: str,
    now: datetime,
    reason: str | None = None,
    refund_amount: int | None = None,
) -> CancelResult:
    """Cancels a booking and frees its dates.

    A guest gets the refund their terms allow. The owner may choose the
    refund (refund_amount), up to what was paid.
    """
    property_id = db.scalars(select(Booking.property_id).where(Booking.id == booking_id)).one()
    prop = lock_property(db, property_id=property_id)
    booking = _reload(db, Booking, booking_id)

    if booking.status == BookingStatus.PENDING:
        open_pages = _close_unpaid(db, booking, BookingStatus.CANCELLED)
        booking.cancelled_at = now
        booking.cancelled_by = by
        booking.cancellation_reason = reason
        db.commit()
        close_checkouts(open_pages)
        return CancelResult(booking, prop, refund_sent=True, was_confirmed=False)

    if booking.status != BookingStatus.CONFIRMED:
        raise ApiError(409, "not_cancellable", "This booking is no longer active.")

    paid = refundable_amount(booking)
    if by == "guest":
        terms = cancellation_terms(prop, booking, now)
        if not terms.can_cancel:
            raise ApiError(
                409,
                "too_late",
                "This stay has already started, so it cannot be cancelled online. "
                "Please contact us.",
            )
        refund = terms.refund
    elif refund_amount is None:
        refund = min(cancellation_terms(prop, booking, now).refund, paid)
    else:
        if not 0 <= refund_amount <= paid:
            raise ApiError(
                422,
                "invalid_refund",
                f"The refund must be between 0 and {emails.format_money(paid, booking.currency)}.",
                max_refund=paid,
            )
        refund = refund_amount

    booking.status = BookingStatus.CANCELLED
    booking.cancelled_at = now
    booking.cancelled_by = by
    booking.cancellation_reason = reason
    booking.refund_amount = refund
    _release_nights(db, booking)
    payment = booking.payment
    if refund > 0 and payment is not None:
        payment.status = PaymentStatus.REFUND_PENDING
        payment.refund_due = refund
    db.commit()

    refund_sent = True
    if refund > 0 and payment is not None:
        refund_sent = send_refund(db, payment.id)
    db.refresh(booking)
    return CancelResult(booking, prop, refund_sent=refund_sent, was_confirmed=True)


def find_booking_for_guest(db: Session, reference: str, token: str) -> Booking:
    """The booking a guest's link points to. A wrong reference and a wrong
    token get the same answer, so references cannot be guessed at."""
    booking = db.scalars(
        select(Booking).where(Booking.reference == reference.strip().upper())
    ).one_or_none()
    if booking is None or not verify_booking_token(booking, token):
        raise not_found("We could not find that booking. Please use the link in your email.")
    return booking


def guest_link_token(booking: Booking) -> str:
    return booking_token(booking)
