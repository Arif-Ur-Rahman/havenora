"""What the website's booking pages call. No sign-in: a guest reaches their
own booking with the secret link they were emailed."""

import hmac
from datetime import date, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Query, Request, Response
from sqlalchemy.orm import Session

from .. import ratelimit
from ..db import get_db, utcnow
from ..errors import ApiError, not_found
from ..schemas import (
    AvailabilityOut,
    BookingCreate,
    BookingCreated,
    BookingOut,
    DayOut,
    GuestCancelRequest,
    PropertyOut,
    QuoteOut,
    StayRequest,
)
from ..services import emails
from ..services.availability import calendar_days, check_stay, property_today
from ..services.bookings import (
    NewBooking,
    cancel_booking,
    create_booking,
    find_booking_for_guest,
    get_property,
    guest_link_token,
)
from ..services.ical import export_calendar
from ..views import booking_out, property_out, quote_out

router = APIRouter(prefix="/api", tags=["booking"])

MAX_CALENDAR_DAYS = 800


def no_store(response: Response) -> None:
    """Availability and bookings must never be served from a cache."""
    response.headers["Cache-Control"] = "no-store"


@router.get("/health", include_in_schema=False)
def health() -> dict:
    return {"status": "ok"}


@router.get("/properties/{slug}", response_model=PropertyOut, dependencies=[Depends(no_store)])
def read_property(slug: str, db: Session = Depends(get_db)):
    return property_out(get_property(db, slug), utcnow())


@router.get(
    "/properties/{slug}/availability",
    response_model=AvailabilityOut,
    dependencies=[Depends(no_store)],
)
def read_availability(
    slug: str,
    start: date | None = Query(None, description="First date. Default: today."),
    end: date | None = Query(
        None, description="Day after the last date. Default: the end of the booking window."
    ),
    db: Session = Depends(get_db),
):
    """Each date with whether its night can be booked, and its price."""
    now = utcnow()
    prop = get_property(db, slug)
    today = property_today(prop, now)
    start = start or today
    end = end or today + timedelta(days=prop.max_advance_days)
    if end <= start or (end - start).days > MAX_CALENDAR_DAYS:
        raise ApiError(422, "invalid_dates", "That date range is not valid.")
    days = calendar_days(db, prop, start, end, now)
    return AvailabilityOut(
        start=start,
        end=end,
        days=[
            DayOut(date=d.date, available=d.available, rate=d.rate, min_nights=d.min_nights)
            for d in days
        ],
    )


@router.post("/properties/{slug}/quote", response_model=QuoteOut, dependencies=[Depends(no_store)])
def quote_stay(slug: str, stay: StayRequest, db: Session = Depends(get_db)):
    """The price of a stay, or why it cannot be booked."""
    prop = get_property(db, slug)
    quote = check_stay(db, prop, stay.check_in, stay.check_out, stay.guests, utcnow())
    return quote_out(quote, stay.guests, prop)


@router.post(
    "/properties/{slug}/bookings",
    response_model=BookingCreated,
    status_code=201,
    dependencies=[Depends(no_store)],
)
def book_stay(slug: str, payload: BookingCreate, request: Request, db: Session = Depends(get_db)):
    """Holds the dates and returns the page where the guest pays. The booking
    is confirmed when the payment arrives."""
    # Each attempt holds dates for a while, so attempts are limited.
    ratelimit.enforce("book", ratelimit.client_ip(request), limit=10, window_seconds=900)
    booking = create_booking(
        db,
        slug,
        NewBooking(
            check_in=payload.check_in,
            check_out=payload.check_out,
            guests=payload.guests,
            first_name=payload.first_name,
            last_name=payload.last_name,
            email=payload.email,
            phone=payload.phone,
            message=payload.message,
            expected_total=payload.expected_total,
        ),
        utcnow(),
    )
    return BookingCreated(
        reference=booking.reference,
        token=guest_link_token(booking),
        payment_url=booking.payment.checkout_url,
        hold_expires_at=booking.hold_expires_at,
    )


@router.get("/bookings/{reference}", response_model=BookingOut, dependencies=[Depends(no_store)])
def read_booking(
    reference: str,
    request: Request,
    token: str = Header(alias="X-Booking-Token"),
    db: Session = Depends(get_db),
):
    ratelimit.enforce("booking", ratelimit.client_ip(request), limit=120, window_seconds=300)
    booking = find_booking_for_guest(db, reference, token)
    return booking_out(booking, booking.prop, utcnow())


@router.post(
    "/bookings/{reference}/cancel", response_model=BookingOut, dependencies=[Depends(no_store)]
)
def cancel_my_booking(
    reference: str,
    payload: GuestCancelRequest,
    request: Request,
    background: BackgroundTasks,
    token: str = Header(alias="X-Booking-Token"),
    db: Session = Depends(get_db),
):
    """Cancels the booking and refunds what its terms allow."""
    ratelimit.enforce("booking", ratelimit.client_ip(request), limit=120, window_seconds=300)
    booking = find_booking_for_guest(db, reference, token)
    now = utcnow()
    result = cancel_booking(db, booking.id, by="guest", now=now, reason=payload.reason)
    if result.was_confirmed:
        messages = emails.booking_cancelled(result.booking, result.prop)
        if not result.refund_sent:
            messages += emails.refund_failed(result.booking, result.booking.refund_amount)
        background.add_task(emails.send_all, messages)
    return booking_out(result.booking, result.prop, now)


@router.get("/properties/{slug}/calendar.ics", include_in_schema=False)
def calendar_feed(slug: str, token: str = "", db: Session = Depends(get_db)):
    """The direct bookings as an iCal feed for the booking platforms. They
    cannot sign in, so the address carries a secret instead."""
    prop = get_property(db, slug)
    if not hmac.compare_digest(prop.ical_export_token.encode(), token.encode()):
        raise not_found()
    return Response(
        content=export_calendar(db, prop, utcnow()),
        media_type="text/calendar; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )
