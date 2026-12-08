"""Which nights can be booked, and whether a requested stay is allowed."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ..errors import ApiError
from ..models import (
    Block,
    Booking,
    BookingNight,
    BookingStatus,
    CalendarFeed,
    ExternalEvent,
    Property,
    RateRule,
)
from .pricing import Quote, build_quote, each_night, min_nights_for, nightly_rate


def property_today(prop: Property, now: datetime) -> date:
    """Today's date at the property, which is what "tomorrow" means to a guest."""
    return now.astimezone(ZoneInfo(prop.timezone)).date()


def bookable_window(prop: Property, now: datetime) -> tuple[date, date]:
    """The nights open for booking: from the first date up to, not including,
    the second."""
    today = property_today(prop, now)
    return (
        today + timedelta(days=prop.min_advance_days),
        today + timedelta(days=prop.max_advance_days),
    )


def holds_dates(now: datetime):
    """Bookings that occupy their dates: confirmed ones, and unpaid ones whose
    hold has not run out. An expired hold stops counting at once, without
    waiting for the clean-up job."""
    return or_(
        Booking.status == BookingStatus.CONFIRMED,
        and_(Booking.status == BookingStatus.PENDING, Booking.hold_expires_at > now),
    )


def closed_ranges(db: Session, property_id: int, start: date, end: date) -> list[tuple[date, date]]:
    """Owner blocks and imported calendar events that overlap [start, end)."""
    blocks = db.execute(
        select(Block.start_date, Block.end_date).where(
            Block.property_id == property_id,
            Block.start_date < end,
            Block.end_date > start,
        )
    ).all()
    events = db.execute(
        select(ExternalEvent.start_date, ExternalEvent.end_date)
        .join(CalendarFeed, CalendarFeed.id == ExternalEvent.feed_id)
        .where(
            ExternalEvent.property_id == property_id,
            CalendarFeed.is_active.is_(True),
            ExternalEvent.start_date < end,
            ExternalEvent.end_date > start,
        )
    ).all()
    return [(row[0], row[1]) for row in (*blocks, *events)]


def occupied_nights(
    db: Session, property_id: int, start: date, end: date, now: datetime
) -> set[date]:
    """Every night in [start, end) that is already taken."""
    nights = set(
        db.scalars(
            select(BookingNight.night)
            .join(Booking, Booking.id == BookingNight.booking_id)
            .where(
                BookingNight.property_id == property_id,
                BookingNight.night >= start,
                BookingNight.night < end,
                holds_dates(now),
            )
        )
    )
    for range_start, range_end in closed_ranges(db, property_id, start, end):
        nights.update(each_night(max(range_start, start), min(range_end, end)))
    return nights


def load_rate_rules(db: Session, property_id: int, start: date, end: date) -> list[RateRule]:
    return list(
        db.scalars(
            select(RateRule).where(
                RateRule.property_id == property_id,
                RateRule.start_date < end,
                RateRule.end_date > start,
            )
        )
    )


@dataclass(frozen=True)
class Day:
    date: date
    # The night starting on this date can be booked.
    available: bool
    rate: int
    # Shortest stay when checking in on this date.
    min_nights: int


def calendar_days(db: Session, prop: Property, start: date, end: date, now: datetime) -> list[Day]:
    first, last = bookable_window(prop, now)
    taken = occupied_nights(db, prop.id, start, end, now)
    rules = load_rate_rules(db, prop.id, start, end)
    return [
        Day(
            date=night,
            available=prop.is_bookable and first <= night < last and night not in taken,
            rate=nightly_rate(prop, rules, night),
            min_nights=min_nights_for(prop, rules, night),
        )
        for night in each_night(start, end)
    ]


def check_stay(
    db: Session, prop: Property, check_in: date, check_out: date, guests: int, now: datetime
) -> Quote:
    """Checks a stay against every booking rule and prices it.

    Raises ApiError with a message for the guest when it is not allowed. For a
    result that holds until the booking is saved, call it while holding the
    property lock (see bookings.lock_property).
    """
    if not prop.is_bookable:
        raise ApiError(409, "not_bookable", "Online booking is not open at the moment.")
    if check_out <= check_in:
        raise ApiError(422, "invalid_dates", "Check-out must be after check-in.")
    if not 1 <= guests <= prop.max_guests:
        raise ApiError(
            422,
            "too_many_guests",
            f"The home sleeps up to {prop.max_guests} guests.",
            max_guests=prop.max_guests,
        )

    first, last = bookable_window(prop, now)
    if check_in < first:
        raise ApiError(422, "too_soon", "That check-in date is too soon to book online.")
    if check_out > last:
        raise ApiError(422, "too_far", "Those dates are too far ahead to book yet.")

    night_count = (check_out - check_in).days
    rules = load_rate_rules(db, prop.id, check_in, check_out)
    min_nights = min_nights_for(prop, rules, check_in)
    if night_count < min_nights:
        raise ApiError(
            422,
            "min_nights",
            f"The minimum stay for these dates is {min_nights} nights.",
            min_nights=min_nights,
        )
    if night_count > prop.max_nights:
        raise ApiError(
            422,
            "max_nights",
            f"The longest stay you can book online is {prop.max_nights} nights.",
            max_nights=prop.max_nights,
        )

    if occupied_nights(db, prop.id, check_in, check_out, now):
        raise ApiError(409, "unavailable", "Those dates are no longer available.")

    return build_quote(prop, rules, check_in, check_out)
