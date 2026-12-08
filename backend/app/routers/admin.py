"""The owner's side: bookings, prices, closed dates and calendar links.

Every route except sign-in needs the session cookie set by POST /login.
"""

import secrets
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from .. import ratelimit
from ..config import get_settings
from ..db import get_db, utcnow
from ..errors import ApiError, not_found
from ..models import (
    AdminUser,
    Block,
    Booking,
    BookingStatus,
    CalendarFeed,
    ExternalEvent,
    PaymentStatus,
    Property,
    RateRule,
)
from ..schemas import (
    AdminBookingOut,
    AdminCalendarOut,
    AdminCancelRequest,
    AdminOut,
    BlockIn,
    BlockOut,
    CalendarBooking,
    CalendarExternal,
    DayOut,
    FeedIn,
    FeedOut,
    FeedSyncOut,
    LoginRequest,
    PropertySettings,
    PropertyUpdate,
    RateRuleIn,
    RateRuleOut,
)
from ..security import (
    SESSION_COOKIE,
    create_session_token,
    read_session_token,
    session_matches,
    verify_dummy_password,
    verify_password,
)
from ..services import emails
from ..services.availability import calendar_days, holds_dates, property_today
from ..services.bookings import (
    cancel_booking,
    get_property,
    lock_property,
    policy_text,
    send_refund,
)
from ..services.ical import FeedError, check_feed_url, sync_feed
from ..views import admin_booking_out, conflicting_booking_ids, property_settings

COOKIE_PATH = "/api/admin"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# Settings that may be emptied. Any other setting sent as null is ignored.
NULLABLE_SETTINGS = {"weekend_nightly_rate", "arrival_details"}


def same_origin(request: Request) -> None:
    """Refuses changes sent from another website.

    The session cookie is SameSite=Strict, which already keeps it out of
    cross-site requests. This is a second check: a browser states where a
    request comes from, and it must be this site.
    """
    if request.method in SAFE_METHODS:
        return
    origin = request.headers.get("origin")
    own_origin = f"{request.url.scheme}://{request.url.netloc}"
    if origin is not None and origin not in (get_settings().site_origin, own_origin):
        raise ApiError(403, "wrong_origin", "This request did not come from the website.")


def require_admin(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    token = request.cookies.get(SESSION_COOKIE)
    session = read_session_token(token) if token else None
    admin = db.get(AdminUser, session[0]) if session else None
    if admin is None or not session_matches(admin, session[1]):
        raise ApiError(401, "not_signed_in", "Please sign in.")
    return admin


# Sign-in routes: checked for origin, but open to people not signed in yet.
auth_router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(same_origin)])
router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(same_origin), Depends(require_admin)],
)


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


@auth_router.post("/login", response_model=AdminOut)
def login(
    payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)
):
    ratelimit.enforce("login-ip", ratelimit.client_ip(request), limit=10, window_seconds=900)
    ratelimit.enforce("login-email", payload.email, limit=10, window_seconds=900)

    admin = db.scalars(select(AdminUser).where(AdminUser.email == payload.email)).one_or_none()
    if admin is None:
        verify_dummy_password(payload.password)
    if (
        admin is None
        or not admin.is_active
        or not verify_password(admin.password_hash, payload.password)
    ):
        raise ApiError(401, "wrong_login", "That email or password is not right.")

    now = utcnow()
    admin.last_login_at = now
    db.commit()
    settings = get_settings()
    response.set_cookie(
        SESSION_COOKIE,
        create_session_token(admin, now),
        max_age=settings.session_hours * 3600,
        httponly=True,
        secure=settings.is_production,
        samesite="strict",
        path=COOKIE_PATH,
    )
    _no_store(response)
    return AdminOut(email=admin.email)


@auth_router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE, path=COOKIE_PATH)


@router.get("/me", response_model=AdminOut)
def me(response: Response, admin: AdminUser = Depends(require_admin)):
    _no_store(response)
    return AdminOut(email=admin.email)


# --- Settings ---------------------------------------------------------------


@router.get("/properties/{slug}", response_model=PropertySettings)
def read_settings(slug: str, db: Session = Depends(get_db)):
    return property_settings(get_property(db, slug))


@router.patch("/properties/{slug}", response_model=PropertySettings)
def update_settings(slug: str, payload: PropertyUpdate, db: Session = Depends(get_db)):
    prop = lock_property(db, slug=slug)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is None and field not in NULLABLE_SETTINGS:
            continue
        setattr(prop, field, value)

    if prop.min_nights > prop.max_nights:
        raise ApiError(
            422, "invalid_settings", "The minimum stay cannot be longer than the maximum."
        )
    if prop.min_advance_days >= prop.max_advance_days:
        raise ApiError(
            422, "invalid_settings", "The booking window must end after the earliest check-in."
        )
    if prop.is_bookable and prop.base_nightly_rate <= 0:
        raise ApiError(
            422, "invalid_settings", "Set the nightly rate before opening online booking."
        )
    db.commit()
    return property_settings(prop)


@router.post("/properties/{slug}/calendar-export-token", response_model=PropertySettings)
def replace_export_token(slug: str, db: Session = Depends(get_db)):
    """Changes the secret in the calendar export address. The old address
    stops working, so the platforms must be given the new one."""
    prop = lock_property(db, slug=slug)
    prop.ical_export_token = secrets.token_urlsafe(32)
    db.commit()
    return property_settings(prop)


# --- Bookings ---------------------------------------------------------------


def _load_booking(db: Session, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id, options=[selectinload(Booking.payments)])
    if booking is None:
        raise not_found("Booking not found")
    return booking


@router.get("/properties/{slug}/bookings", response_model=list[AdminBookingOut])
def list_bookings(
    slug: str,
    response: Response,
    show: Literal["upcoming", "past", "cancelled", "unpaid", "all"] = "upcoming",
    q: str | None = Query(None, max_length=100, description="Reference, name or email"),
    db: Session = Depends(get_db),
):
    _no_store(response)
    prop = get_property(db, slug)
    now = utcnow()
    today = property_today(prop, now)

    statement = (
        select(Booking)
        .where(Booking.property_id == prop.id)
        .options(selectinload(Booking.payments))
        .limit(300)
    )
    if show == "upcoming":
        statement = statement.where(
            Booking.status == BookingStatus.CONFIRMED, Booking.check_out >= today
        ).order_by(Booking.check_in)
    elif show == "past":
        statement = statement.where(
            Booking.status == BookingStatus.CONFIRMED, Booking.check_out < today
        ).order_by(Booking.check_in.desc())
    elif show == "cancelled":
        statement = statement.where(Booking.status == BookingStatus.CANCELLED).order_by(
            Booking.cancelled_at.desc()
        )
    elif show == "unpaid":
        statement = statement.where(
            Booking.status.in_([BookingStatus.PENDING, BookingStatus.EXPIRED])
        ).order_by(Booking.created_at.desc())
    else:
        statement = statement.order_by(Booking.created_at.desc())

    if q and q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                Booking.reference.like(term),
                Booking.email.like(term),
                func.concat(Booking.first_name, " ", Booking.last_name).like(term),
            )
        )

    conflicts = conflicting_booking_ids(db, prop.id)
    return [admin_booking_out(booking, prop, now, conflicts) for booking in db.scalars(statement)]


@router.get("/bookings/{booking_id}", response_model=AdminBookingOut)
def read_booking(booking_id: int, response: Response, db: Session = Depends(get_db)):
    _no_store(response)
    booking = _load_booking(db, booking_id)
    prop = booking.prop
    return admin_booking_out(booking, prop, utcnow(), conflicting_booking_ids(db, prop.id))


@router.post("/bookings/{booking_id}/cancel", response_model=AdminBookingOut)
def cancel(
    booking_id: int,
    payload: AdminCancelRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Cancels a booking. The owner chooses the refund; left out, it is what
    the booking's terms allow."""
    _load_booking(db, booking_id)
    now = utcnow()
    result = cancel_booking(
        db,
        booking_id,
        by="admin",
        now=now,
        reason=payload.reason,
        refund_amount=payload.refund_amount,
    )
    if result.was_confirmed:
        messages = emails.booking_cancelled(result.booking, result.prop)
        if not payload.notify_guest:
            messages = [m for m in messages if m.to != result.booking.email]
        if not result.refund_sent:
            messages += emails.refund_failed(result.booking, result.booking.refund_amount)
        background.add_task(emails.send_all, messages)
    booking = _load_booking(db, booking_id)
    return admin_booking_out(booking, result.prop, now, conflicting_booking_ids(db, result.prop.id))


@router.post("/bookings/{booking_id}/retry-refund", response_model=AdminBookingOut)
def retry_refund(booking_id: int, db: Session = Depends(get_db)):
    """Tries again to send a refund that did not go through."""
    booking = _load_booking(db, booking_id)
    payment = booking.payment
    if payment is None or payment.status != PaymentStatus.REFUND_PENDING:
        raise ApiError(409, "no_refund_due", "There is no refund waiting on this booking.")
    if not send_refund(db, payment.id):
        raise ApiError(
            502,
            "refund_failed",
            "The payment provider did not accept the refund. Try again later, or send it "
            "from the provider's dashboard.",
        )
    db.expire_all()
    booking = _load_booking(db, booking_id)
    prop = booking.prop
    return admin_booking_out(booking, prop, utcnow(), conflicting_booking_ids(db, prop.id))


@router.post("/bookings/{booking_id}/resend-confirmation", status_code=204)
def resend_confirmation(
    booking_id: int, background: BackgroundTasks, db: Session = Depends(get_db)
):
    booking = _load_booking(db, booking_id)
    if booking.status != BookingStatus.CONFIRMED:
        raise ApiError(409, "not_confirmed", "Only a confirmed booking has a confirmation.")
    policy = policy_text(booking.free_cancellation_days, booking.late_cancellation_refund_percent)
    guest_only = [
        m for m in emails.booking_confirmed(booking, booking.prop, policy) if m.to == booking.email
    ]
    background.add_task(emails.send_all, guest_only)


# --- Calendar ---------------------------------------------------------------


@router.get("/properties/{slug}/calendar", response_model=AdminCalendarOut)
def read_calendar(
    slug: str,
    response: Response,
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
):
    """Everything on the calendar between two dates: direct bookings, closed
    dates, the platforms' reservations, and each night's price."""
    _no_store(response)
    now = utcnow()
    prop = get_property(db, slug)
    today = property_today(prop, now)
    start = start or today.replace(day=1)
    end = end or start + timedelta(days=186)
    if end <= start or (end - start).days > 800:
        raise ApiError(422, "invalid_dates", "That date range is not valid.")

    bookings = db.scalars(
        select(Booking)
        .where(
            Booking.property_id == prop.id,
            holds_dates(now),
            Booking.check_in < end,
            Booking.check_out > start,
        )
        .order_by(Booking.check_in)
    ).all()
    blocks = db.scalars(
        select(Block)
        .where(Block.property_id == prop.id, Block.start_date < end, Block.end_date > start)
        .order_by(Block.start_date)
    ).all()
    external = db.execute(
        select(ExternalEvent, CalendarFeed.name)
        .join(CalendarFeed, CalendarFeed.id == ExternalEvent.feed_id)
        .where(
            ExternalEvent.property_id == prop.id,
            CalendarFeed.is_active.is_(True),
            ExternalEvent.start_date < end,
            ExternalEvent.end_date > start,
        )
        .order_by(ExternalEvent.start_date)
    ).all()

    return AdminCalendarOut(
        start=start,
        end=end,
        today=today,
        days=[
            DayOut(date=d.date, available=d.available, rate=d.rate, min_nights=d.min_nights)
            for d in calendar_days(db, prop, start, end, now)
        ],
        bookings=[
            CalendarBooking(
                id=b.id,
                reference=b.reference,
                status=b.status.value,
                check_in=b.check_in,
                check_out=b.check_out,
                guest_name=f"{b.first_name} {b.last_name}",
                guests=b.guests,
            )
            for b in bookings
        ],
        blocks=[BlockOut.model_validate(block) for block in blocks],
        external=[
            CalendarExternal(
                feed_name=feed_name,
                start_date=event.start_date,
                end_date=event.end_date,
                summary=event.summary,
            )
            for event, feed_name in external
        ],
    )


# --- Closed dates -----------------------------------------------------------


@router.get("/properties/{slug}/blocks", response_model=list[BlockOut])
def list_blocks(slug: str, db: Session = Depends(get_db)):
    prop = get_property(db, slug)
    today = property_today(prop, utcnow())
    return db.scalars(
        select(Block)
        .where(Block.property_id == prop.id, Block.end_date > today)
        .order_by(Block.start_date)
    ).all()


@router.post("/properties/{slug}/blocks", response_model=BlockOut, status_code=201)
def create_block(slug: str, payload: BlockIn, db: Session = Depends(get_db)):
    """Closes dates. Refused if a guest already holds any of them: cancel
    that booking first, so the guest is told and refunded."""
    prop = lock_property(db, slug=slug)
    now = utcnow()
    clash = db.scalars(
        select(Booking)
        .where(
            Booking.property_id == prop.id,
            holds_dates(now),
            Booking.check_in < payload.end_date,
            Booking.check_out > payload.start_date,
        )
        .limit(1)
    ).one_or_none()
    if clash is not None:
        raise ApiError(
            409,
            "dates_booked",
            f"Booking {clash.reference} is on those dates. Cancel it first, or choose other dates.",
        )
    block = Block(
        property_id=prop.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reason=payload.reason,
    )
    db.add(block)
    db.commit()
    return block


@router.delete("/blocks/{block_id}", status_code=204)
def delete_block(block_id: int, db: Session = Depends(get_db)):
    block = db.get(Block, block_id)
    if block is None:
        raise not_found()
    db.delete(block)
    db.commit()


# --- Prices for particular dates --------------------------------------------


@router.get("/properties/{slug}/rate-rules", response_model=list[RateRuleOut])
def list_rate_rules(slug: str, db: Session = Depends(get_db)):
    prop = get_property(db, slug)
    return db.scalars(
        select(RateRule).where(RateRule.property_id == prop.id).order_by(RateRule.start_date)
    ).all()


@router.post("/properties/{slug}/rate-rules", response_model=RateRuleOut, status_code=201)
def create_rate_rule(slug: str, payload: RateRuleIn, db: Session = Depends(get_db)):
    prop = get_property(db, slug)
    rule = RateRule(property_id=prop.id, **payload.model_dump())
    db.add(rule)
    db.commit()
    return rule


@router.put("/rate-rules/{rule_id}", response_model=RateRuleOut)
def update_rate_rule(rule_id: int, payload: RateRuleIn, db: Session = Depends(get_db)):
    rule = db.get(RateRule, rule_id)
    if rule is None:
        raise not_found()
    for field, value in payload.model_dump().items():
        setattr(rule, field, value)
    db.commit()
    return rule


@router.delete("/rate-rules/{rule_id}", status_code=204)
def delete_rate_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(RateRule, rule_id)
    if rule is None:
        raise not_found()
    db.delete(rule)
    db.commit()


# --- Calendar links with the platforms --------------------------------------


def _feed_out(db: Session, feed: CalendarFeed) -> FeedOut:
    out = FeedOut.model_validate(feed)
    out.event_count = db.scalar(
        select(func.count()).select_from(ExternalEvent).where(ExternalEvent.feed_id == feed.id)
    )
    return out


@router.get("/properties/{slug}/calendar-feeds", response_model=list[FeedOut])
def list_feeds(slug: str, response: Response, db: Session = Depends(get_db)):
    _no_store(response)
    prop = get_property(db, slug)
    feeds = db.scalars(
        select(CalendarFeed).where(CalendarFeed.property_id == prop.id).order_by(CalendarFeed.id)
    ).all()
    return [_feed_out(db, feed) for feed in feeds]


def _sync(db: Session, feed_id: int, background: BackgroundTasks) -> FeedSyncOut:
    result = sync_feed(db, feed_id, utcnow())
    if result.ok and result.new_conflicts and result.prop is not None:
        background.add_task(
            emails.send_all,
            emails.calendar_conflicts(result.prop, result.feed_name, result.new_conflicts),
        )
    db.expire_all()
    feed = db.get(CalendarFeed, feed_id)
    if feed is None:
        raise not_found()
    return FeedSyncOut(
        ok=result.ok, event_count=result.event_count, error=result.error, feed=_feed_out(db, feed)
    )


@router.post("/properties/{slug}/calendar-feeds", response_model=FeedSyncOut, status_code=201)
def create_feed(
    slug: str, payload: FeedIn, background: BackgroundTasks, db: Session = Depends(get_db)
):
    """Links a platform's calendar and reads it straight away."""
    prop: Property = get_property(db, slug)
    try:
        check_feed_url(payload.url)
    except FeedError as error:
        raise ApiError(422, "invalid_feed", str(error)) from error
    feed = CalendarFeed(property_id=prop.id, name=payload.name, url=payload.url)
    db.add(feed)
    db.commit()
    return _sync(db, feed.id, background)


@router.post("/calendar-feeds/{feed_id}/sync", response_model=FeedSyncOut)
def sync_now(feed_id: int, background: BackgroundTasks, db: Session = Depends(get_db)):
    if db.get(CalendarFeed, feed_id) is None:
        raise not_found()
    return _sync(db, feed_id, background)


@router.delete("/calendar-feeds/{feed_id}", status_code=204)
def delete_feed(feed_id: int, db: Session = Depends(get_db)):
    """Unlinks a platform's calendar. Its reservations stop closing dates
    here."""
    feed = db.get(CalendarFeed, feed_id)
    if feed is None:
        raise not_found()
    db.delete(feed)
    db.commit()
