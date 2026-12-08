"""Unpaid holds running out, late payments, cancellations and refunds."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select

from app.models import Booking, BookingNight, BookingStatus, Payment, PaymentStatus
from app.services.bookings import policy_text
from app.services.payments import get_provider

from .conftest import SLUG, book, next_weekday, pay, read_booking

MONDAY = 0
MELBOURNE = ZoneInfo("Australia/Melbourne")


def cancel(client, created, **body):
    return client.post(
        f"/api/bookings/{created['reference']}/cancel",
        headers={"X-Booking-Token": created["token"]},
        json=body,
    )


def check_in_at(day) -> datetime:
    return datetime.combine(day, datetime.min.time(), tzinfo=MELBOURNE).replace(hour=15)


def is_free(client, day) -> bool:
    days = client.get(f"/api/properties/{SLUG}/availability").json()["days"]
    return next(d["available"] for d in days if d["date"] == str(day))


# --- Holds -------------------------------------------------------------------


def test_an_unpaid_hold_runs_out_and_frees_the_dates(client, clock):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    assert is_free(client, monday) is False

    clock.advance(minutes=39)
    assert is_free(client, monday) is False
    assert read_booking(client, created)["status"] == "pending"

    clock.advance(minutes=2)
    # Free at once, before any clean-up job has run.
    assert is_free(client, monday) is True
    expired = read_booking(client, created)
    assert expired["status"] == "expired"
    assert expired["payment_url"] is None

    other = book(client, monday, monday + timedelta(days=2), email="bob@example.com")
    assert other.status_code == 201


def test_a_late_payment_is_honoured_when_the_dates_are_still_free(client, clock, outbox):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    clock.advance(minutes=45)
    # Someone looks at other dates, which tidies the expired hold away.
    book(client, monday + timedelta(days=7), monday + timedelta(days=9), email="bob@example.com")
    assert read_booking(client, created)["status"] == "expired"

    pay(client, created)
    assert read_booking(client, created)["status"] == "confirmed"
    assert is_free(client, monday) is False
    assert outbox[0].subject.startswith("Your stay at Havenora is confirmed")


def test_a_late_payment_is_refunded_when_someone_else_has_the_dates(client, clock, outbox, db):
    monday = next_weekday(MONDAY)
    late = book(client, monday, monday + timedelta(days=2)).json()
    clock.advance(minutes=45)
    winner = book(client, monday, monday + timedelta(days=2), email="bob@example.com").json()
    pay(client, winner)
    outbox.clear()

    pay(client, late)

    assert read_booking(client, late)["status"] == "expired"
    assert read_booking(client, late)["refund_status"] == "sent"
    assert read_booking(client, winner)["status"] == "confirmed"
    late_session = late["payment_url"].rsplit("/", 1)[-1]
    assert get_provider("mock").refunds == [(late_session, 55_000)]
    assert "could not confirm" in outbox[0].subject
    assert "refunded in full" in outbox[0].text
    # Exactly one guest holds the two nights.
    assert db.scalar(select(func.count()).select_from(BookingNight)) == 2


def test_a_guest_can_release_their_unpaid_hold(client, outbox):
    monday = next_weekday(MONDAY)
    created = book(client, monday, monday + timedelta(days=2)).json()
    response = cancel(client, created)
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert is_free(client, monday) is True
    assert outbox == []  # nothing was paid, so there is nothing to announce
    session_id = created["payment_url"].rsplit("/", 1)[-1]
    assert get_provider("mock").expired == [session_id]

    # The closed payment page cannot be paid any more.
    pay(client, created)
    assert read_booking(client, created)["status"] == "cancelled"
    assert read_booking(client, created)["refund_status"] == "sent"


# --- Cancellation ------------------------------------------------------------


def confirmed(client, weeks_ahead=4):
    monday = next_weekday(MONDAY, weeks_ahead=weeks_ahead)
    created = book(client, monday, monday + timedelta(days=3)).json()
    pay(client, created)
    return monday, created


def test_cancelling_early_refunds_everything(client, outbox):
    monday, created = confirmed(client)
    terms = read_booking(client, created)["cancellation"]
    assert terms["can_cancel"] is True
    assert terms["refund_if_cancelled_now"] == 75_000
    assert datetime.fromisoformat(terms["free_until"]) == check_in_at(monday) - timedelta(days=7)
    outbox.clear()

    response = cancel(client, created, reason="Change of plans")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "cancelled"
    assert body["refund_amount"] == 75_000
    assert body["refund_status"] == "sent"
    assert body["arrival_details"] is None
    assert is_free(client, monday) is True
    assert get_provider("mock").refunds[-1][1] == 75_000
    assert [email.to for email in outbox] == ["ada@example.com", "owner@example.com"]
    assert "$750.00 AUD" in outbox[0].text
    assert "Change of plans" in outbox[1].text

    again = cancel(client, created)
    assert again.status_code == 409
    assert len(get_provider("mock").refunds) == 1


def test_cancelling_late_refunds_the_agreed_share(client, clock):
    monday, created = confirmed(client)
    clock.now = check_in_at(monday) - timedelta(days=7) + timedelta(minutes=1)
    assert read_booking(client, created)["cancellation"]["refund_if_cancelled_now"] == 37_500

    body = cancel(client, created).json()
    assert body["refund_amount"] == 37_500
    assert get_provider("mock").refunds[-1][1] == 37_500


def test_the_full_refund_deadline_is_inclusive(client, clock):
    monday, created = confirmed(client)
    clock.now = check_in_at(monday) - timedelta(days=7)
    assert cancel(client, created).json()["refund_amount"] == 75_000


def test_a_stay_that_has_started_cannot_be_cancelled_online(client, clock):
    monday, created = confirmed(client)
    clock.now = check_in_at(monday)
    assert read_booking(client, created)["cancellation"]["can_cancel"] is False
    response = cancel(client, created)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "too_late"
    assert read_booking(client, created)["status"] == "confirmed"


def test_a_booking_keeps_the_terms_it_was_made_under(client, admin, clock):
    monday, created = confirmed(client)
    admin.patch(
        f"/api/admin/properties/{SLUG}",
        json={"free_cancellation_days": 0, "late_cancellation_refund_percent": 0},
    )
    assert "non-refundable" in client.get(f"/api/properties/{SLUG}").json()["cancellation_policy"]
    terms = read_booking(client, created)["cancellation"]
    assert terms["refund_if_cancelled_now"] == 75_000
    assert "Free cancellation up to 7 days" in terms["policy"]


def test_a_failed_refund_stays_owed_until_it_is_sent(client, admin, outbox, db):
    monday, created = confirmed(client)
    outbox.clear()
    get_provider("mock").fail = True

    body = cancel(client, created).json()
    # The booking is cancelled and the dates freed even though the money has
    # not moved yet.
    assert body["status"] == "cancelled"
    assert body["refund_amount"] == 75_000
    assert body["refund_status"] == "pending"
    assert is_free(client, monday) is True
    payment = db.scalars(select(Payment)).one()
    assert payment.status == PaymentStatus.REFUND_PENDING and payment.refund_due == 75_000
    assert any("did not go through" in email.subject for email in outbox)

    booking_id = db.scalars(select(Booking.id)).one()
    assert admin.post(f"/api/admin/bookings/{booking_id}/retry-refund").status_code == 502

    get_provider("mock").fail = False
    retried = admin.post(f"/api/admin/bookings/{booking_id}/retry-refund")
    assert retried.status_code == 200
    assert retried.json()["payment"]["status"] == "refunded"
    assert retried.json()["payment"]["refunded_amount"] == 75_000
    assert read_booking(client, created)["refund_status"] == "sent"
    assert get_provider("mock").refunds == [(payment.session_id, 75_000)]
    assert admin.post(f"/api/admin/bookings/{booking_id}/retry-refund").status_code == 409


def test_the_owner_chooses_the_refund_when_cancelling(client, admin, outbox, db):
    monday, created = confirmed(client)
    booking_id = db.scalars(select(Booking.id)).one()
    outbox.clear()

    too_much = admin.post(
        f"/api/admin/bookings/{booking_id}/cancel", json={"refund_amount": 75_001}
    )
    assert too_much.status_code == 422

    response = admin.post(
        f"/api/admin/bookings/{booking_id}/cancel",
        json={"refund_amount": 60_000, "reason": "Maintenance", "notify_guest": False},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "cancelled" and body["cancelled_by"] == "admin"
    assert body["refund_amount"] == 60_000
    assert body["payment"]["refunded_amount"] == 60_000
    assert body["refundable"] == 15_000
    assert [email.to for email in outbox] == ["owner@example.com"]
    assert db.scalars(select(Booking.status)).one() == BookingStatus.CANCELLED


def test_cancellation_terms_read_naturally():
    assert policy_text(7, 0) == (
        "Free cancellation up to 7 days before check-in. After that, the booking is non-refundable."
    )
    assert policy_text(1, 50) == (
        "Free cancellation up to 1 day before check-in. After that, 50% of the total is "
        "refunded if you cancel before check-in."
    )
    assert policy_text(0, 0) == "This booking is non-refundable."
    assert policy_text(0, 30) == "30% of the total is refunded if you cancel before check-in."
    assert policy_text(14, 100) == "Cancel any time before check-in for a full refund."
