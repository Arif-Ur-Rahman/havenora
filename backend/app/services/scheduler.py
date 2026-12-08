"""Housekeeping that runs on a timer inside the API process:

- every minute, release unpaid bookings whose hold has run out;
- every CALENDAR_SYNC_MINUTES, re-read the platforms' calendars.

Neither is needed for correctness. An expired hold stops blocking dates the
moment it expires (availability.holds_dates), and calendars can be synced by
hand from the admin. With several API processes, a MySQL named lock makes
sure only one of them does the work each time.
"""

import asyncio
import logging

from sqlalchemy import select, text

from ..config import get_settings
from ..db import get_engine, get_sessionmaker, utcnow
from ..models import CalendarFeed, Property
from . import emails
from .bookings import expire_stale_holds, lock_property
from .ical import sync_feed

log = logging.getLogger(__name__)

LOCK_NAME = "havenora_scheduler"
TICK_SECONDS = 60


def release_expired_holds() -> int:
    released = 0
    with get_sessionmaker()() as db:
        for property_id in db.scalars(select(Property.id)).all():
            prop = lock_property(db, property_id=property_id)
            released += expire_stale_holds(db, prop, utcnow())
            db.commit()
    return released


def sync_all_feeds() -> None:
    with get_sessionmaker()() as db:
        feed_ids = db.scalars(select(CalendarFeed.id).where(CalendarFeed.is_active.is_(True))).all()
        for feed_id in feed_ids:
            result = sync_feed(db, feed_id, utcnow())
            if not result.ok:
                log.warning("Calendar %s could not be synced: %s", result.feed_name, result.error)
            elif result.new_conflicts and result.prop is not None:
                emails.send_all(
                    emails.calendar_conflicts(result.prop, result.feed_name, result.new_conflicts)
                )


def run_once(sync_calendars: bool) -> None:
    """One round of housekeeping, skipped if another process is doing it."""
    with get_engine().connect() as connection:
        if connection.scalar(text("SELECT GET_LOCK(:name, 0)"), {"name": LOCK_NAME}) != 1:
            return
        try:
            release_expired_holds()
            if sync_calendars:
                sync_all_feeds()
        finally:
            connection.execute(text("SELECT RELEASE_LOCK(:name)"), {"name": LOCK_NAME})


async def run_forever() -> None:
    sync_every = max(1, get_settings().calendar_sync_minutes * 60 // TICK_SECONDS)
    tick = 0
    while True:
        try:
            await asyncio.to_thread(run_once, tick % sync_every == 0)
        except Exception:
            log.exception("Scheduled housekeeping failed")
        tick += 1
        await asyncio.sleep(TICK_SECONDS)
