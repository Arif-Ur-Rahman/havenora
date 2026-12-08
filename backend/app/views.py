"""Turns database rows into API responses."""

from datetime import datetime

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import (
    Booking,
    BookingStatus,
    CalendarFeed,
    ExternalEvent,
    PaymentStatus,
    Property,
)
from .schemas import (
    AdminBookingOut,
    BookingOut,
    CancellationOut,
    NightOut,
    PaymentOut,
    PropertyOut,
    PropertySettings,
    QuoteOut,
)
from .services.availability import bookable_window, property_today
from .services.bookings import cancellation_terms, policy_text, refundable_amount
from .services.pricing import Quote


def property_out(prop: Property, now: datetime) -> PropertyOut:
    first, last = bookable_window(prop, now)
    return PropertyOut(
        slug=prop.slug,
        name=prop.name,
        currency=prop.currency,
        timezone=prop.timezone,
        max_guests=prop.max_guests,
        check_in_time=prop.check_in_time,
        check_out_time=prop.check_out_time,
        is_bookable=prop.is_bookable,
        min_nights=prop.min_nights,
        max_nights=prop.max_nights,
        cleaning_fee=prop.cleaning_fee,
        weekly_discount_percent=prop.weekly_discount_percent,
        monthly_discount_percent=prop.monthly_discount_percent,
        cancellation_policy=policy_text(
            prop.free_cancellation_days, prop.late_cancellation_refund_percent
        ),
        today=property_today(prop, now),
        first_bookable=first,
        last_bookable=last,
        hold_minutes=get_settings().hold_minutes,
    )


def property_settings(prop: Property) -> PropertySettings:
    settings = PropertySettings.model_validate(prop)
    settings.ical_export_url = (
        f"{get_settings().site_url}/api/properties/{prop.slug}/calendar.ics"
        f"?token={prop.ical_export_token}"
    )
    settings.cancellation_policy = policy_text(
        prop.free_cancellation_days, prop.late_cancellation_refund_percent
    )
    return settings


def quote_out(quote: Quote, guests: int, prop: Property) -> QuoteOut:
    return QuoteOut(
        check_in=quote.check_in,
        check_out=quote.check_out,
        nights=quote.night_count,
        guests=guests,
        currency=quote.currency,
        nightly_rates=[NightOut(date=n.night, rate=n.rate) for n in quote.nights],
        nightly_total=quote.nightly_total,
        discount=quote.discount,
        discount_label=quote.discount_label,
        cleaning_fee=quote.cleaning_fee,
        total=quote.total,
        cancellation_policy=policy_text(
            prop.free_cancellation_days, prop.late_cancellation_refund_percent
        ),
    )


def _booking_policy(booking: Booking) -> str:
    return policy_text(booking.free_cancellation_days, booking.late_cancellation_refund_percent)


def _shown_status(booking: Booking, now: datetime) -> str:
    """An unpaid booking whose hold has run out is already expired to the
    guest, even before the clean-up job has marked it."""
    if (
        booking.status == BookingStatus.PENDING
        and booking.hold_expires_at is not None
        and booking.hold_expires_at <= now
    ):
        return BookingStatus.EXPIRED.value
    return booking.status.value


def booking_out(booking: Booking, prop: Property, now: datetime) -> BookingOut:
    status = _shown_status(booking, now)
    payment = booking.payment
    terms = cancellation_terms(prop, booking, now)

    refund_status = "none"
    if booking.refund_amount > 0 and payment is not None:
        refund_status = "pending" if payment.status == PaymentStatus.REFUND_PENDING else "sent"

    return BookingOut(
        reference=booking.reference,
        property_name=prop.name,
        timezone=prop.timezone,
        status=status,
        check_in=booking.check_in,
        check_out=booking.check_out,
        nights=booking.night_count,
        guests=booking.guests,
        check_in_time=prop.check_in_time,
        check_out_time=prop.check_out_time,
        first_name=booking.first_name,
        last_name=booking.last_name,
        email=booking.email,
        phone=booking.phone,
        currency=booking.currency,
        nightly_rates=[NightOut(**night) for night in booking.nightly_rates],
        nightly_total=booking.nightly_total,
        discount=booking.discount,
        discount_label=booking.discount_label,
        cleaning_fee=booking.cleaning_fee,
        total=booking.total,
        payment_url=payment.checkout_url if status == "pending" and payment else None,
        hold_expires_at=booking.hold_expires_at if status == "pending" else None,
        refund_amount=booking.refund_amount,
        refund_status=refund_status,
        cancellation=CancellationOut(
            can_cancel=terms.can_cancel,
            refund_if_cancelled_now=terms.refund,
            free_until=terms.free_until,
            policy=_booking_policy(booking),
        ),
        arrival_details=(
            prop.arrival_details if booking.status == BookingStatus.CONFIRMED else None
        ),
    )


def conflicting_booking_ids(db: Session, property_id: int) -> set[int]:
    """Confirmed bookings whose dates also appear in a platform's calendar."""
    return set(
        db.scalars(
            select(Booking.id)
            .join(
                ExternalEvent,
                and_(
                    ExternalEvent.property_id == Booking.property_id,
                    ExternalEvent.start_date < Booking.check_out,
                    ExternalEvent.end_date > Booking.check_in,
                ),
            )
            .join(CalendarFeed, CalendarFeed.id == ExternalEvent.feed_id)
            .where(
                Booking.property_id == property_id,
                Booking.status == BookingStatus.CONFIRMED,
                CalendarFeed.is_active.is_(True),
            )
            .distinct()
        )
    )


def admin_booking_out(
    booking: Booking, prop: Property, now: datetime, conflicts: set[int]
) -> AdminBookingOut:
    payment = booking.payment
    return AdminBookingOut(
        id=booking.id,
        reference=booking.reference,
        status=_shown_status(booking, now),
        check_in=booking.check_in,
        check_out=booking.check_out,
        nights=booking.night_count,
        guests=booking.guests,
        first_name=booking.first_name,
        last_name=booking.last_name,
        email=booking.email,
        phone=booking.phone,
        message=booking.message,
        currency=booking.currency,
        nightly_rates=[NightOut(**night) for night in booking.nightly_rates],
        nightly_total=booking.nightly_total,
        discount=booking.discount,
        discount_label=booking.discount_label,
        cleaning_fee=booking.cleaning_fee,
        total=booking.total,
        refund_amount=booking.refund_amount,
        created_at=booking.created_at,
        confirmed_at=booking.confirmed_at,
        cancelled_at=booking.cancelled_at,
        cancelled_by=booking.cancelled_by,
        cancellation_reason=booking.cancellation_reason,
        hold_expires_at=booking.hold_expires_at,
        payment=PaymentOut.model_validate(payment) if payment else None,
        refundable=refundable_amount(booking),
        policy_refund=cancellation_terms(prop, booking, now).refund,
        cancellation_policy=_booking_policy(booking),
        has_conflict=booking.id in conflicts,
    )
