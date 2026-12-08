"""Calendar links with the booking platforms (iCal)."""

from datetime import date, timedelta
from zoneinfo import ZoneInfo

import pytest
from icalendar import Calendar
from sqlalchemy import func, select

from app.db import utcnow
from app.models import CalendarFeed, ExternalEvent, Property
from app.services import ical
from app.services.ical import FeedError, check_feed_url, parse_feed, sync_feed

from .conftest import SLUG, book, next_weekday, pay, property_today

MONDAY = 0
MELBOURNE = ZoneInfo("Australia/Melbourne")


def feed_text(*events: tuple[date, date, str]) -> str:
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Platform//Calendar//EN"]
    for index, (start, end, summary) in enumerate(events):
        lines += [
            "BEGIN:VEVENT",
            f"UID:event-{index}@platform",
            f"DTSTART;VALUE=DATE:{start:%Y%m%d}",
            f"DTEND;VALUE=DATE:{end:%Y%m%d}",
            f"SUMMARY:{summary}",
            "END:VEVENT",
        ]
    return "\r\n".join([*lines, "END:VCALENDAR", ""])


def add_feed(db, name="Airbnb") -> int:
    prop = db.scalars(select(Property)).one()
    feed = CalendarFeed(property_id=prop.id, name=name, url="https://platform.example/cal.ics")
    db.add(feed)
    db.commit()
    return feed.id


def is_free(client, day) -> bool:
    days = client.get(f"/api/properties/{SLUG}/availability").json()["days"]
    return next(d["available"] for d in days if d["date"] == str(day))


# --- Reading a platform's calendar -------------------------------------------


def test_parsing_reads_whole_day_and_timed_events():
    today = date(2027, 1, 1)
    text = "\r\n".join(
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "BEGIN:VEVENT",
            "UID:whole-days",
            "DTSTART;VALUE=DATE:20270117",
            "DTEND;VALUE=DATE:20270120",
            "SUMMARY:Reserved",
            "END:VEVENT",
            # 3 pm on the 10th to 10 am on the 12th, Melbourne time, given in UTC.
            "BEGIN:VEVENT",
            "UID:timed",
            "DTSTART:20270210T040000Z",
            "DTEND:20270211T230000Z",
            "END:VEVENT",
            "BEGIN:VEVENT",
            "UID:no-end",
            "DTSTART;VALUE=DATE:20270301",
            "END:VEVENT",
            "BEGIN:VEVENT",
            "UID:cancelled",
            "DTSTART;VALUE=DATE:20270401",
            "DTEND;VALUE=DATE:20270405",
            "STATUS:CANCELLED",
            "END:VEVENT",
            "BEGIN:VEVENT",
            "UID:long-ago",
            "DTSTART;VALUE=DATE:20261201",
            "DTEND;VALUE=DATE:20261205",
            "END:VEVENT",
            "END:VCALENDAR",
            "",
        ]
    )
    events = {event.uid: event for event in parse_feed(text, MELBOURNE, today)}
    assert set(events) == {"whole-days", "timed", "no-end"}
    assert (events["whole-days"].start, events["whole-days"].end) == (
        date(2027, 1, 17),
        date(2027, 1, 20),
    )
    assert events["whole-days"].summary == "Reserved"
    assert (events["timed"].start, events["timed"].end) == (date(2027, 2, 10), date(2027, 2, 12))
    assert (events["no-end"].start, events["no-end"].end) == (date(2027, 3, 1), date(2027, 3, 2))


def test_something_that_is_not_a_calendar_is_refused():
    with pytest.raises(FeedError):
        parse_feed("<html>Sign in</html>", MELBOURNE, date(2027, 1, 1))


def test_feeds_must_be_public_web_addresses(monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "allow_private_feed_hosts", False)
    for address in (
        "ftp://example.com/cal.ics",
        "file:///etc/passwd",
        "http://127.0.0.1/cal.ics",
        "http://localhost:3306/",
        "http://10.0.0.5/cal.ics",
        "http://169.254.169.254/latest/meta-data/",
        "http://[::1]/cal.ics",
    ):
        with pytest.raises(FeedError):
            check_feed_url(address)


def test_a_platform_reservation_closes_the_dates(client, db):
    monday = next_weekday(MONDAY)
    feed_id = add_feed(db)
    text = feed_text((monday, monday + timedelta(days=3), "Reserved"))

    result = sync_feed(db, feed_id, utcnow(), fetch=lambda url: text)
    assert result.ok and result.event_count == 1 and result.new_conflicts == []

    assert is_free(client, monday) is False
    assert is_free(client, monday + timedelta(days=3)) is True
    refused = book(client, monday + timedelta(days=1), monday + timedelta(days=4), expected_total=1)
    assert refused.status_code == 409 and refused.json()["error"]["code"] == "unavailable"

    # The next sync replaces the events: the reservation was cancelled there.
    assert sync_feed(db, feed_id, utcnow(), fetch=lambda url: feed_text()).ok
    assert is_free(client, monday) is True


def test_a_feed_that_cannot_be_read_keeps_its_last_known_reservations(client, db):
    monday = next_weekday(MONDAY)
    feed_id = add_feed(db)
    text = feed_text((monday, monday + timedelta(days=3), "Reserved"))
    sync_feed(db, feed_id, utcnow(), fetch=lambda url: text)

    def unreachable(url):
        raise FeedError("The calendar address could not be reached.")

    result = sync_feed(db, feed_id, utcnow(), fetch=unreachable)
    assert result.ok is False
    assert is_free(client, monday) is False  # still closed
    db.expire_all()
    feed = db.get(CalendarFeed, feed_id)
    assert feed.last_status == "error" and "could not be reached" in feed.last_error
    assert db.scalar(select(func.count()).select_from(ExternalEvent)) == 1


def test_an_overlap_with_a_direct_booking_is_reported_once(client, db):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=3)).json()
    pay(client, created)
    feed_id = add_feed(db, "Vrbo")
    text = feed_text((monday + timedelta(days=2), monday + timedelta(days=5), "Reserved"))

    first = sync_feed(db, feed_id, utcnow(), fetch=lambda url: text)
    assert first.new_conflicts == [
        (
            created["reference"],
            monday,
            monday + timedelta(days=3),
            monday + timedelta(days=2),
            monday + timedelta(days=5),
        )
    ]
    # The same overlap on the next sync is not news.
    assert sync_feed(db, feed_id, utcnow(), fetch=lambda url: text).new_conflicts == []


def test_downloading_follows_redirects_and_limits_size(monkeypatch):
    import httpx2

    calls = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(str(request.url))
        if request.url.path == "/start":
            return httpx2.Response(302, headers={"location": "/cal.ics"})
        if request.url.path == "/cal.ics":
            return httpx2.Response(200, text=feed_text())
        if request.url.path == "/huge":
            return httpx2.Response(200, content=b"x" * (ical.MAX_FEED_BYTES + 1))
        return httpx2.Response(404)

    real_client = httpx2.Client
    monkeypatch.setattr(
        ical.httpx,
        "Client",
        lambda **kwargs: real_client(transport=httpx2.MockTransport(handler), **kwargs),
    )
    assert "BEGIN:VCALENDAR" in ical.fetch_feed("https://platform.example/start")
    assert calls == ["https://platform.example/start", "https://platform.example/cal.ics"]
    with pytest.raises(FeedError, match="too large"):
        ical.fetch_feed("https://platform.example/huge")
    with pytest.raises(FeedError, match="404"):
        ical.fetch_feed("https://platform.example/missing")


# --- The calendar the platforms read from us -----------------------------------


def test_export_lists_confirmed_bookings_and_closed_dates_without_names(client, admin, db):
    monday = next_weekday(MONDAY)
    paid = book(client, monday, monday + timedelta(days=3)).json()
    pay(client, paid)
    book(client, monday + timedelta(days=7), monday + timedelta(days=9), email="bob@example.com")
    admin.post(
        f"/api/admin/properties/{SLUG}/blocks",
        json={
            "start_date": str(monday + timedelta(days=14)),
            "end_date": str(monday + timedelta(days=16)),
            "reason": "Family visiting",
        },
    )

    url = f"/api/properties/{SLUG}/calendar.ics"
    assert client.get(url).status_code == 404
    assert client.get(url, params={"token": "wrong"}).status_code == 404
    response = client.get(url, params={"token": "export-secret"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/calendar")

    events = Calendar.from_ical(response.text).walk("VEVENT")
    ranges = sorted((e.decoded("DTSTART"), e.decoded("DTEND")) for e in events)
    assert ranges == [
        (monday, monday + timedelta(days=3)),  # the paid booking; the unpaid hold is left out
        (monday + timedelta(days=14), monday + timedelta(days=16)),
    ]
    assert "Lovelace" not in response.text and "ada@example.com" not in response.text
    assert "Family visiting" not in response.text


def test_past_stays_are_left_out_of_the_export(client, db):
    from app.models import Block

    prop = db.scalars(select(Property)).one()
    today = property_today()
    db.add(Block(property_id=prop.id, start_date=today - timedelta(days=9), end_date=today))
    db.commit()
    response = client.get(f"/api/properties/{SLUG}/calendar.ics", params={"token": "export-secret"})
    assert Calendar.from_ical(response.text).walk("VEVENT") == []
