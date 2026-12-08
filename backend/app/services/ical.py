"""Calendar links with the booking platforms, in the iCal format they all use.

Import: each platform publishes an iCal address listing its reservations.
       sync_feed() reads it and closes the same dates here.
Export: export_calendar() lists the direct bookings and owner blocks, for the
       platforms to import, so a direct booking closes the dates there too.

iCal is refreshed on a timer by both sides, not instantly, so a small window
for a double booking always remains. sync_feed() reports any overlap it finds
with a confirmed direct booking so the owner hears about it straight away.
"""

import ipaddress
import logging
import socket
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

import httpx2 as httpx
from icalendar import Calendar, Event
from sqlalchemy import and_, delete, select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Block, Booking, BookingStatus, CalendarFeed, ExternalEvent, Property
from .availability import property_today
from .bookings import lock_property

log = logging.getLogger(__name__)

MAX_FEED_BYTES = 5_000_000
MAX_EVENTS = 5_000
MAX_REDIRECTS = 5
FETCH_TIMEOUT = 20.0


class FeedError(Exception):
    """A calendar feed could not be read. The message is shown to the owner."""


def check_feed_url(url: str) -> None:
    """Refuses addresses a calendar feed has no reason to use.

    The server fetches whatever address is saved here, so without this check
    it could be pointed at machines on its own private network.
    """
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise FeedError("The calendar address must start with https://")
    if get_settings().allow_private_feed_hosts:
        return
    try:
        port = parts.port or (443 if parts.scheme == "https" else 80)
        resolved = socket.getaddrinfo(parts.hostname, port, proto=socket.IPPROTO_TCP)
    except (socket.gaierror, ValueError) as error:
        raise FeedError("The calendar address could not be found.") from error
    for info in resolved:
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise FeedError("The calendar address must be a public internet address.")


def fetch_feed(url: str) -> str:
    """Downloads a feed, following a few redirects and checking each hop."""
    with httpx.Client(timeout=FETCH_TIMEOUT, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            check_feed_url(url)
            try:
                with client.stream(
                    "GET", url, headers={"User-Agent": "calendar-sync", "Accept": "text/calendar"}
                ) as response:
                    if response.is_redirect and response.headers.get("location"):
                        url = urljoin(url, response.headers["location"])
                        continue
                    if response.status_code != 200:
                        raise FeedError(f"The calendar address answered {response.status_code}.")
                    body = bytearray()
                    for chunk in response.iter_bytes():
                        body += chunk
                        if len(body) > MAX_FEED_BYTES:
                            raise FeedError("The calendar is too large to read.")
                    return body.decode("utf-8", errors="replace")
            except httpx.HTTPError as error:
                raise FeedError("The calendar address could not be reached.") from error
    raise FeedError("The calendar address redirects too many times.")


@dataclass(frozen=True)
class FeedEvent:
    uid: str
    start: date
    end: date
    summary: str | None


def _as_date(value, tz: ZoneInfo) -> date:
    """iCal events are whole days or exact times. Times become the date at
    the property."""
    if isinstance(value, datetime):
        return (value.astimezone(tz) if value.tzinfo else value).date()
    return value


def parse_feed(text: str, tz: ZoneInfo, today: date) -> list[FeedEvent]:
    """The reservations and closed periods in a feed that have not ended yet."""
    try:
        calendar = Calendar.from_ical(text)
    except Exception as error:
        raise FeedError("That address did not return a calendar.") from error

    events: list[FeedEvent] = []
    for index, component in enumerate(calendar.walk("VEVENT")):
        if len(events) >= MAX_EVENTS:
            break
        try:
            if str(component.get("STATUS", "")).upper() == "CANCELLED":
                continue
            start = _as_date(component.decoded("DTSTART"), tz)
            end = _as_date(component.decoded("DTEND"), tz) if "DTEND" in component else start
        except Exception:
            # One unreadable event should not hide the rest of the calendar.
            log.warning("Skipped an unreadable calendar event")
            continue
        if end <= start:
            end = start + timedelta(days=1)
        if end <= today:
            continue
        summary = str(component.get("SUMMARY", "")).strip()[:255] or None
        uid = str(component.get("UID", "")).strip()[:255] or f"event-{index}"
        events.append(FeedEvent(uid=uid, start=start, end=end, summary=summary))
    return events


def _conflicts(db: Session, feed: CalendarFeed, today: date) -> set[tuple]:
    """Confirmed direct bookings that overlap one of this feed's events."""
    rows = db.execute(
        select(
            Booking.reference,
            Booking.check_in,
            Booking.check_out,
            ExternalEvent.start_date,
            ExternalEvent.end_date,
        )
        .join(
            ExternalEvent,
            and_(
                ExternalEvent.property_id == Booking.property_id,
                ExternalEvent.start_date < Booking.check_out,
                ExternalEvent.end_date > Booking.check_in,
            ),
        )
        .where(
            ExternalEvent.feed_id == feed.id,
            Booking.status == BookingStatus.CONFIRMED,
            Booking.check_out > today,
        )
    ).all()
    return {tuple(row) for row in rows}


@dataclass
class SyncResult:
    ok: bool
    feed_name: str
    prop: Property | None = None
    event_count: int = 0
    error: str | None = None
    # Overlaps with confirmed direct bookings that were not there before.
    new_conflicts: list[tuple] = field(default_factory=list)


def sync_feed(db: Session, feed_id: int, now: datetime, fetch=None) -> SyncResult:
    """Replaces a feed's saved events with what the platform publishes now.

    If the feed cannot be read, the events from the last good sync are kept:
    a platform being down must not reopen dates that are booked there.
    `fetch` replaces the download in tests.
    """
    feed = db.get(CalendarFeed, feed_id)
    if feed is None:
        return SyncResult(False, "", error="This calendar no longer exists.")
    name, url, property_id = feed.name, feed.url, feed.property_id
    prop = db.get(Property, property_id)
    today = property_today(prop, now)
    db.commit()  # No transaction is left open while the feed downloads.

    def record(status: str, error: str | None) -> None:
        # A plain UPDATE: harmless if the feed was deleted in the meantime.
        db.execute(
            update(CalendarFeed)
            .where(CalendarFeed.id == feed_id)
            .values(last_synced_at=now, last_status=status, last_error=error)
        )

    try:
        events = parse_feed((fetch or fetch_feed)(url), ZoneInfo(prop.timezone), today)
    except FeedError as error:
        record("error", str(error)[:500])
        db.commit()
        return SyncResult(False, name, prop, error=str(error))

    prop = lock_property(db, property_id=property_id)
    feed = db.scalars(
        select(CalendarFeed)
        .where(CalendarFeed.id == feed_id)
        .execution_options(populate_existing=True)
    ).one_or_none()
    if feed is None:
        db.rollback()
        return SyncResult(False, name, prop, error="This calendar no longer exists.")
    before = _conflicts(db, feed, today)
    db.execute(delete(ExternalEvent).where(ExternalEvent.feed_id == feed_id))
    db.add_all(
        ExternalEvent(
            feed_id=feed_id,
            property_id=property_id,
            uid=event.uid,
            start_date=event.start,
            end_date=event.end,
            summary=event.summary,
        )
        for event in events
    )
    db.flush()
    new_conflicts = sorted(_conflicts(db, feed, today) - before)
    record("ok", None)
    db.commit()
    return SyncResult(True, name, prop, event_count=len(events), new_conflicts=new_conflicts)


def export_calendar(db: Session, prop: Property, now: datetime) -> bytes:
    """Direct bookings and owner blocks as an iCal calendar. It names no
    guest: platforms only need to know the dates are taken."""
    today = property_today(prop, now)
    calendar = Calendar()
    calendar.add("prodid", f"-//{prop.name}//Direct bookings//EN")
    calendar.add("version", "2.0")
    calendar.add("calscale", "GREGORIAN")
    calendar.add("x-wr-calname", f"{prop.name} direct bookings")

    def add(uid: str, start: date, end: date, summary: str) -> None:
        event = Event()
        event.add("uid", uid)
        event.add("dtstamp", now)
        event.add("dtstart", start)
        event.add("dtend", end)
        event.add("summary", summary)
        calendar.add_component(event)

    bookings = db.scalars(
        select(Booking)
        .where(
            Booking.property_id == prop.id,
            Booking.status == BookingStatus.CONFIRMED,
            Booking.check_out > today,
        )
        .order_by(Booking.check_in)
    )
    for booking in bookings:
        add(
            f"booking-{booking.reference}@{prop.slug}",
            booking.check_in,
            booking.check_out,
            f"{prop.name} direct booking",
        )

    blocks = db.scalars(
        select(Block)
        .where(Block.property_id == prop.id, Block.end_date > today)
        .order_by(Block.start_date)
    )
    for block in blocks:
        add(f"block-{block.id}@{prop.slug}", block.start_date, block.end_date, "Not available")

    return calendar.to_ical()
