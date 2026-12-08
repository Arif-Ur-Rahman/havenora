"""The owner's side of the API."""

from datetime import timedelta

from sqlalchemy import select

from app.models import AdminUser
from app.security import hash_password

from .conftest import ADMIN_EMAIL, ADMIN_PASSWORD, SLUG, book, next_weekday, pay, quote

MONDAY = 0
SETTINGS = f"/api/admin/properties/{SLUG}"


def login(client, email=ADMIN_EMAIL, password=ADMIN_PASSWORD):
    return client.post("/api/admin/login", json={"email": email, "password": password})


# --- Signing in ----------------------------------------------------------------


def test_everything_needs_a_sign_in(client):
    for method, url in (
        ("get", "/api/admin/me"),
        ("get", SETTINGS),
        ("patch", SETTINGS),
        ("get", f"{SETTINGS}/bookings"),
        ("get", f"{SETTINGS}/calendar"),
        ("post", f"{SETTINGS}/blocks"),
        ("post", "/api/admin/bookings/1/cancel"),
        ("delete", "/api/admin/calendar-feeds/1"),
    ):
        response = getattr(client, method)(url)
        assert response.status_code == 401, (method, url)
        assert response.json()["error"]["code"] == "not_signed_in"


def test_sign_in_sets_a_locked_down_cookie(client):
    response = login(client)
    assert response.status_code == 200
    assert response.json() == {"email": ADMIN_EMAIL}
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api/admin" in cookie
    assert client.get("/api/admin/me").json() == {"email": ADMIN_EMAIL}

    assert client.post("/api/admin/logout").status_code == 204
    assert client.get("/api/admin/me").status_code == 401


def test_wrong_credentials_get_the_same_answer(client):
    wrong_password = login(client, password="not the password")
    unknown_email = login(client, email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()
    assert "set-cookie" not in wrong_password.headers


def test_repeated_wrong_passwords_are_locked_out_for_a_while(client):
    for _ in range(10):
        assert login(client, password="guess").status_code == 401
    assert login(client).status_code == 429  # even the right password must wait


def test_changing_the_password_signs_out_older_sessions(admin, db):
    owner = db.scalars(select(AdminUser)).one()
    owner.password_hash = hash_password("a brand new password")
    db.commit()
    assert admin.get("/api/admin/me").status_code == 401


def test_a_tampered_session_is_refused(admin):
    token = admin.cookies.get("havenora_admin")
    admin.cookies.clear()

    def me(session: str) -> int:
        return admin.get(
            "/api/admin/me", headers={"Cookie": f"havenora_admin={session}"}
        ).status_code

    assert me(token) == 200
    assert me(token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")) == 401
    assert me("not-a-session") == 401


def test_changes_from_another_website_are_refused(admin):
    response = admin.patch(
        SETTINGS, json={"cleaning_fee": 1}, headers={"Origin": "https://evil.example"}
    )
    assert response.status_code == 403
    assert admin.get(SETTINGS).json()["cleaning_fee"] == 15_000
    ours = admin.patch(
        SETTINGS, json={"cleaning_fee": 16_000}, headers={"Origin": "http://testserver"}
    )
    assert ours.status_code == 200


# --- Settings and prices -----------------------------------------------------


def test_settings_can_be_changed_a_few_at_a_time(admin):
    before = admin.get(SETTINGS).json()
    assert before["ical_export_url"] == (
        f"http://testserver/api/properties/{SLUG}/calendar.ics?token=export-secret"
    )
    response = admin.patch(
        SETTINGS, json={"base_nightly_rate": 26_000, "weekend_nightly_rate": None, "min_nights": 3}
    )
    assert response.status_code == 200, response.text
    after = response.json()
    assert after["base_nightly_rate"] == 26_000
    assert after["weekend_nightly_rate"] is None
    assert after["min_nights"] == 3
    assert after["cleaning_fee"] == before["cleaning_fee"]  # untouched

    friday = next_weekday(4)
    assert quote(admin, friday, friday + timedelta(days=3))["nightly_total"] == 78_000


def test_settings_that_make_no_sense_are_refused(admin):
    def refused(**changes):
        response = admin.patch(SETTINGS, json=changes)
        assert response.status_code == 422, response.text
        return response.json()["error"]

    assert refused(min_nights=30)["code"] == "invalid_settings"
    assert refused(base_nightly_rate=0)["code"] == "invalid_settings"  # still open for booking
    assert refused(base_nightly_rate=-5)["code"] == "invalid_request"
    assert refused(late_cancellation_refund_percent=101)["code"] == "invalid_request"
    assert refused(max_guests=0)["code"] == "invalid_request"
    assert admin.get(SETTINGS).json()["min_nights"] == 2


def test_replacing_the_calendar_export_secret_disables_the_old_address(admin):
    old = admin.get(SETTINGS).json()["ical_export_url"]
    new = admin.post(f"{SETTINGS}/calendar-export-token").json()["ical_export_url"]
    assert new != old
    assert admin.get(old.removeprefix("http://testserver")).status_code == 404
    assert admin.get(new.removeprefix("http://testserver")).status_code == 200


def test_prices_for_particular_dates(admin):
    monday = next_weekday(MONDAY)
    rule = {
        "label": "School holidays",
        "start_date": str(monday),
        "end_date": str(monday + timedelta(days=2)),
        "nightly_rate": 40_000,
        "min_nights": 3,
    }
    created = admin.post(f"{SETTINGS}/rate-rules", json=rule)
    assert created.status_code == 201, created.text
    rule_id = created.json()["id"]

    stay = quote(admin, monday, monday + timedelta(days=3))
    assert [night["rate"] for night in stay["nightly_rates"]] == [40_000, 40_000, 20_000]
    too_short = admin.post(
        f"/api/properties/{SLUG}/quote",
        json={"check_in": str(monday), "check_out": str(monday + timedelta(days=2)), "guests": 2},
    )
    assert too_short.json()["error"]["min_nights"] == 3

    updated = admin.put(f"/api/admin/rate-rules/{rule_id}", json={**rule, "nightly_rate": 45_000})
    assert updated.json()["nightly_rate"] == 45_000
    assert len(admin.get(f"{SETTINGS}/rate-rules").json()) == 1

    backwards = admin.post(
        f"{SETTINGS}/rate-rules", json={**rule, "end_date": str(monday - timedelta(days=1))}
    )
    assert backwards.status_code == 422

    assert admin.delete(f"/api/admin/rate-rules/{rule_id}").status_code == 204
    assert quote(admin, monday, monday + timedelta(days=3))["nightly_total"] == 60_000


# --- Closed dates ------------------------------------------------------------


def test_closing_dates_blocks_guests_and_reopening_frees_them(admin):
    monday = next_weekday(MONDAY)
    block = {"start_date": str(monday), "end_date": str(monday + timedelta(days=4))}
    created = admin.post(f"{SETTINGS}/blocks", json={**block, "reason": "  Painting  "})
    assert created.status_code == 201
    assert created.json()["reason"] == "Painting"

    refused = book(admin, monday + timedelta(days=2), monday + timedelta(days=5), expected_total=1)
    assert refused.status_code == 409
    assert [b["id"] for b in admin.get(f"{SETTINGS}/blocks").json()] == [created.json()["id"]]

    assert admin.delete(f"/api/admin/blocks/{created.json()['id']}").status_code == 204
    assert book(admin, monday + timedelta(days=2), monday + timedelta(days=5)).status_code == 201


def test_dates_a_guest_holds_cannot_be_closed_over_them(admin):
    monday = next_weekday(MONDAY)
    reference = book(admin, monday, monday + timedelta(days=3)).json()["reference"]
    response = admin.post(
        f"{SETTINGS}/blocks",
        json={
            "start_date": str(monday + timedelta(days=2)),
            "end_date": str(monday + timedelta(days=6)),
        },
    )
    assert response.status_code == 409
    assert reference in response.json()["error"]["message"]
    # Starting on the guest's check-out day is fine.
    assert (
        admin.post(
            f"{SETTINGS}/blocks",
            json={
                "start_date": str(monday + timedelta(days=3)),
                "end_date": str(monday + timedelta(days=6)),
            },
        ).status_code
        == 201
    )


# --- Bookings and the calendar -------------------------------------------------


def test_bookings_are_listed_and_searchable(admin):
    monday = next_weekday(MONDAY)
    paid = book(admin, monday, monday + timedelta(days=3)).json()
    pay(admin, paid)
    unpaid = book(
        admin,
        monday + timedelta(days=7),
        monday + timedelta(days=9),
        email="grace@example.com",
        first_name="Grace",
        last_name="Hopper",
    ).json()

    upcoming = admin.get(f"{SETTINGS}/bookings").json()
    assert [b["reference"] for b in upcoming] == [paid["reference"]]
    entry = upcoming[0]
    assert entry["status"] == "confirmed" and entry["payment"]["status"] == "paid"
    assert entry["refundable"] == 75_000 and entry["policy_refund"] == 75_000
    assert entry["has_conflict"] is False

    held = admin.get(f"{SETTINGS}/bookings", params={"show": "unpaid"}).json()
    assert [b["reference"] for b in held] == [unpaid["reference"]]
    assert len(admin.get(f"{SETTINGS}/bookings", params={"show": "all"}).json()) == 2

    def search(term):
        found = admin.get(f"{SETTINGS}/bookings", params={"show": "all", "q": term}).json()
        return [b["reference"] for b in found]

    assert search("grace hop") == [unpaid["reference"]]
    assert search("ada@example") == [paid["reference"]]
    assert search(paid["reference"][-4:].lower()) == [paid["reference"]]
    assert search("nobody") == []

    detail = admin.get(f"/api/admin/bookings/{entry['id']}").json()
    assert detail["message"] == "Arriving late in the evening."
    assert admin.get("/api/admin/bookings/99999").status_code == 404


def test_calendar_shows_everything_on_the_dates(admin, db, outbox):
    from app.db import utcnow
    from app.services.ical import sync_feed

    from .test_calendar_sync import add_feed, feed_text

    monday = next_weekday(MONDAY)
    paid = book(admin, monday, monday + timedelta(days=3)).json()
    pay(admin, paid)
    admin.post(
        f"{SETTINGS}/blocks",
        json={
            "start_date": str(monday + timedelta(days=5)),
            "end_date": str(monday + timedelta(days=6)),
        },
    )
    feed_id = add_feed(db, "Airbnb")
    text = feed_text((monday + timedelta(days=2), monday + timedelta(days=4), "Reserved"))
    sync_feed(db, feed_id, utcnow(), fetch=lambda url: text)

    calendar = admin.get(
        f"{SETTINGS}/calendar",
        params={"start": str(monday), "end": str(monday + timedelta(days=7))},
    ).json()
    assert [(b["reference"], b["guest_name"]) for b in calendar["bookings"]] == [
        (paid["reference"], "Ada Lovelace")
    ]
    assert len(calendar["blocks"]) == 1
    assert calendar["external"] == [
        {
            "feed_name": "Airbnb",
            "start_date": str(monday + timedelta(days=2)),
            "end_date": str(monday + timedelta(days=4)),
            "summary": "Reserved",
        }
    ]
    assert [day["available"] for day in calendar["days"]] == [
        False,  # booked
        False,
        False,  # booked, and on Airbnb too
        False,  # Airbnb
        True,
        False,  # closed by the owner
        True,
    ]
    # The overlap is flagged on the booking.
    assert admin.get(f"{SETTINGS}/bookings").json()[0]["has_conflict"] is True


def test_linking_a_platform_calendar_reads_it_at_once(admin, monkeypatch):
    from app.services import ical

    from .test_calendar_sync import feed_text

    monday = next_weekday(MONDAY)
    text = feed_text((monday, monday + timedelta(days=2), "Reserved"))
    monkeypatch.setattr(ical, "fetch_feed", lambda url: text)

    created = admin.post(
        f"{SETTINGS}/calendar-feeds", json={"name": "Airbnb", "url": "https://airbnb.example/c.ics"}
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["ok"] is True and body["event_count"] == 1
    assert body["feed"]["last_status"] == "ok" and body["feed"]["event_count"] == 1

    feeds = admin.get(f"{SETTINGS}/calendar-feeds").json()
    assert [feed["name"] for feed in feeds] == ["Airbnb"]

    bad = admin.post(f"{SETTINGS}/calendar-feeds", json={"name": "Odd", "url": "ftp://x.example/c"})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "invalid_feed"

    assert admin.delete(f"/api/admin/calendar-feeds/{body['feed']['id']}").status_code == 204
    assert admin.get(f"{SETTINGS}/calendar-feeds").json() == []
    # Unlinking reopens the dates.
    assert book(admin, monday, monday + timedelta(days=2)).status_code == 201
