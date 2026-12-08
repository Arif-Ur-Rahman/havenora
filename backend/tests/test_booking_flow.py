"""The guest's path: look at the calendar, get a price, book, pay."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from sqlalchemy import func, select

from app.models import Booking, BookingNight, BookingStatus, Payment, PaymentStatus
from app.services.payments import get_provider

from .conftest import SLUG, book, guest, next_weekday, pay, property_today, quote, read_booking

MONDAY, THURSDAY = 0, 3


def availability(client) -> dict[str, dict]:
    response = client.get(f"/api/properties/{SLUG}/availability")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    return {day["date"]: day for day in response.json()["days"]}


def test_property_describes_the_booking_rules(client):
    body = client.get(f"/api/properties/{SLUG}").json()
    assert body["is_bookable"] is True
    assert body["max_guests"] == 8
    assert body["check_in_time"] == "15:00:00"
    assert body["today"] == str(property_today())
    assert body["first_bookable"] == str(property_today() + timedelta(days=1))
    assert "Free cancellation up to 7 days" in body["cancellation_policy"]
    assert "50%" in body["cancellation_policy"]


def test_unknown_property_is_not_found(client):
    response = client.get("/api/properties/nowhere")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_calendar_opens_tomorrow_and_prices_each_night(client):
    days = availability(client)
    today = property_today()
    assert days[str(today)]["available"] is False  # earliest check-in is tomorrow
    assert days[str(today + timedelta(days=1))]["available"] is True
    assert str(today + timedelta(days=365)) not in days

    friday = next_weekday(4)
    assert days[str(friday)]["rate"] == 30_000
    assert days[str(friday + timedelta(days=3))]["rate"] == 20_000


def test_quote_prices_a_stay(client):
    monday = next_weekday(MONDAY)
    body = quote(client, monday, monday + timedelta(days=3))
    assert body["nights"] == 3
    assert body["nightly_total"] == 60_000
    assert body["cleaning_fee"] == 15_000
    assert body["total"] == 75_000
    assert [night["rate"] for night in body["nightly_rates"]] == [20_000] * 3


def test_quote_explains_why_a_stay_is_refused(client):
    monday = next_weekday(MONDAY)

    def refusal(check_in, check_out, guests=2):
        response = client.post(
            f"/api/properties/{SLUG}/quote",
            json={"check_in": str(check_in), "check_out": str(check_out), "guests": guests},
        )
        return response.status_code, response.json()["error"]["code"]

    assert refusal(monday, monday + timedelta(days=1)) == (422, "min_nights")
    assert refusal(monday, monday + timedelta(days=29)) == (422, "max_nights")
    assert refusal(monday, monday) == (422, "invalid_dates")
    assert refusal(monday, monday + timedelta(days=3), guests=9) == (422, "too_many_guests")
    assert refusal(property_today(), property_today() + timedelta(days=3)) == (422, "too_soon")
    far = property_today() + timedelta(days=364)
    assert refusal(far, far + timedelta(days=3)) == (422, "too_far")


def test_booking_holds_the_dates_then_payment_confirms_it(client, outbox, db):
    monday = next_weekday(MONDAY)
    thursday = monday + timedelta(days=3)

    response = book(client, monday, thursday)
    assert response.status_code == 201, response.text
    created = response.json()
    assert created["reference"].startswith("HVN-")
    assert created["payment_url"].startswith("http://testserver/api/dev/mock-payment/")

    # Held but unpaid: the nights are closed to everyone else, nothing is emailed.
    booking = read_booking(client, created)
    assert booking["status"] == "pending"
    assert booking["payment_url"] == created["payment_url"]
    assert booking["arrival_details"] is None
    days = availability(client)
    assert [days[str(monday + timedelta(days=n))]["available"] for n in range(4)] == [
        False,
        False,
        False,
        True,  # the check-out day is free for the next guest to arrive
    ]
    assert outbox == []

    paid = pay(client, created)
    assert paid.status_code == 303
    assert paid.headers["location"].endswith(f"token={created['token']}&paid=1")

    booking = read_booking(client, created)
    assert booking["status"] == "confirmed"
    assert booking["payment_url"] is None
    assert booking["total"] == 75_000
    assert booking["arrival_details"].startswith("Arrival notes for confirmed guests")
    assert booking["cancellation"]["can_cancel"] is True

    # The guest and the owner are both told.
    assert [email.to for email in outbox] == ["ada@example.com", "owner@example.com"]
    guest_email = outbox[0]
    assert created["reference"] in guest_email.subject
    assert f"token={created['token']}" in guest_email.text
    assert "Arrival notes for confirmed guests" in guest_email.text
    assert "$750.00 AUD" in guest_email.text
    assert "Ada Lovelace" in outbox[1].text and "+61 400 000 000" in outbox[1].text

    payment = db.scalars(select(Payment)).one()
    assert payment.status == PaymentStatus.PAID and payment.amount == 75_000


def test_paying_twice_confirms_once(client, outbox):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    pay(client, created)
    pay(client, created)
    assert len(outbox) == 2  # one confirmation each for guest and owner, not two


def test_taken_dates_are_refused_but_back_to_back_stays_are_fine(client):
    monday = next_weekday(MONDAY)
    thursday = monday + timedelta(days=3)
    assert book(client, monday, thursday).status_code == 201

    overlapping = book(
        client,
        monday + timedelta(days=2),
        thursday + timedelta(days=2),
        email="bob@example.com",
        expected_total=1,
    )
    assert overlapping.status_code == 409
    assert overlapping.json()["error"]["code"] == "unavailable"

    # Arriving the day the first guest leaves, and leaving the day they arrive.
    assert (
        book(client, thursday, thursday + timedelta(days=2), email="bob@example.com").status_code
        == 201
    )
    assert (
        book(client, monday - timedelta(days=2), monday, email="cy@example.com").status_code == 201
    )


def test_only_one_of_many_simultaneous_bookings_gets_the_dates(client, db):
    """The point of the whole design: ten guests press "Book" at once."""
    monday = next_weekday(MONDAY)
    total = quote(client, monday, monday + timedelta(days=3))["total"]

    def attempt(index: int) -> int:
        # Each guest wants a slightly different stay; all include the Tuesday night.
        check_in = monday + timedelta(days=index % 2)
        check_out = monday + timedelta(days=3 + index % 2)
        return book(
            client, check_in, check_out, email=f"guest{index}@example.com", expected_total=total
        ).status_code

    with ThreadPoolExecutor(max_workers=10) as pool:
        results = list(pool.map(attempt, range(10)))

    assert sorted(results) == [201] + [409] * 9
    assert db.scalar(select(func.count()).select_from(Booking)) == 1
    assert db.scalar(select(func.count()).select_from(BookingNight)) == 3


def test_price_shown_to_the_guest_must_still_be_the_price(client, admin):
    monday = next_weekday(MONDAY)
    old_total = quote(client, monday, monday + timedelta(days=2))["total"]
    admin.patch(f"/api/admin/properties/{SLUG}", json={"base_nightly_rate": 25_000})

    response = book(client, monday, monday + timedelta(days=2), expected_total=old_total)
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "price_changed"
    assert error["total"] == 65_000
    # Nothing was held by the refused attempt.
    assert book(client, monday, monday + timedelta(days=2)).status_code == 201


def test_a_guest_who_tries_again_is_not_blocked_by_their_own_hold(client, db):
    monday = next_weekday(MONDAY)
    first = book(client, monday, monday + timedelta(days=3)).json()
    # Their own hold makes the calendar and the quote show the dates as taken.
    # Submitting the booking form again, with the same email, still works.
    second = book(
        client, monday + timedelta(days=1), monday + timedelta(days=4), expected_total=75_000
    )
    assert second.status_code == 201, second.text

    assert read_booking(client, first)["status"] == "expired"
    # The earlier payment page is closed so it cannot be paid by mistake.
    first_session = first["payment_url"].rsplit("/", 1)[-1]
    assert get_provider("mock").expired == [first_session]
    held = db.scalars(select(BookingNight.night).order_by(BookingNight.night)).all()
    assert held == [monday + timedelta(days=n) for n in (1, 2, 3)]


def test_guest_details_are_checked(client):
    monday = next_weekday(MONDAY)

    def errors(**overrides):
        response = book(
            client, monday, monday + timedelta(days=2), expected_total=55_000, **overrides
        )
        assert response.status_code == 422
        return response.json()["error"]["fields"]

    assert "email" in errors(email="not-an-email")
    assert "phone" in errors(phone="call me")
    assert "first_name" in errors(first_name="   ")
    assert "first_name" in errors(first_name="Ada\nBcc: someone@example.com")
    assert "agree_to_terms" in errors(agree_to_terms=False)
    assert "message" in errors(message="x" * 1001)


def test_booking_link_needs_its_secret(client):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    url = f"/api/bookings/{created['reference']}"

    assert client.get(url).status_code == 422  # no token at all
    wrong = client.get(url, headers={"X-Booking-Token": "0" * 40})
    missing = client.get("/api/bookings/HVN-ZZZZZZ", headers={"X-Booking-Token": created["token"]})
    assert wrong.status_code == missing.status_code == 404
    assert wrong.json() == missing.json()  # no hint about which references exist
    odd = client.get(url, headers={"X-Booking-Token": "naïve".encode("latin-1")})
    assert odd.status_code == 404


def test_closed_property_takes_no_bookings(client, admin):
    admin.patch(f"/api/admin/properties/{SLUG}", json={"is_bookable": False})
    monday = next_weekday(MONDAY)
    response = book(client, monday, monday + timedelta(days=2), expected_total=55_000)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "not_bookable"
    assert not any(day["available"] for day in availability(client).values())


def test_payment_provider_failure_releases_the_dates(client, db):
    get_provider("mock").fail = True
    monday = next_weekday(MONDAY)
    response = book(client, monday, monday + timedelta(days=2), expected_total=55_000)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "payment_unavailable"
    assert db.scalars(select(Booking.status)).one() == BookingStatus.EXPIRED
    assert db.scalar(select(func.count()).select_from(BookingNight)) == 0

    get_provider("mock").fail = False
    assert book(client, monday, monday + timedelta(days=2)).status_code == 201


def test_too_many_attempts_are_slowed_down(client):
    monday = next_weekday(MONDAY)
    statuses = [
        book(client, monday, monday + timedelta(days=2), expected_total=1, **guest()).status_code
        for _ in range(11)
    ]
    assert statuses[:10] == [409] * 10  # refused for the wrong price, but counted
    assert statuses[10] == 429
