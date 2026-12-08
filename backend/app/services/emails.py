"""Emails to guests and the owner. Plain text, sent over SMTP.

Without SMTP_HOST nothing is sent: each message is written to the log
instead, which is what a developer's machine wants.
"""

import logging
import smtplib
import ssl
from dataclasses import dataclass
from datetime import date, datetime
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from ..config import get_settings
from ..models import Booking, Property
from ..security import booking_token

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Email:
    to: str
    subject: str
    text: str
    reply_to: str | None = None


def format_money(cents: int, currency: str = "AUD") -> str:
    sign = "-" if cents < 0 else ""
    return f"{sign}${abs(cents) // 100:,}.{abs(cents) % 100:02d} {currency}"


def format_date(value: date) -> str:
    return f"{value:%a} {value.day} {value:%b %Y}"


def format_time(value) -> str:
    hour = value.hour % 12 or 12
    minutes = f":{value.minute:02d}" if value.minute else ""
    return f"{hour}{minutes} {'am' if value.hour < 12 else 'pm'}"


def manage_url(booking: Booking) -> str:
    """The guest's private link to view or cancel the booking."""
    site = get_settings().site_url
    return f"{site}/booking?ref={booking.reference}&token={booking_token(booking)}"


def _stay_lines(booking: Booking, prop: Property) -> str:
    nights = booking.night_count
    lines = [
        f"Booking reference: {booking.reference}",
        f"Check-in:  {format_date(booking.check_in)}, from {format_time(prop.check_in_time)}",
        f"Check-out: {format_date(booking.check_out)}, by {format_time(prop.check_out_time)}",
        f"Stay:      {nights} night{'s' if nights != 1 else ''}, "
        f"{booking.guests} guest{'s' if booking.guests != 1 else ''}",
    ]
    return "\n".join(lines)


def _price_lines(booking: Booking) -> str:
    lines = [f"Nights:       {format_money(booking.nightly_total, booking.currency)}"]
    if booking.discount:
        label = f" ({booking.discount_label})" if booking.discount_label else ""
        lines.append(f"Discount:     {format_money(-booking.discount, booking.currency)}{label}")
    if booking.cleaning_fee:
        lines.append(f"Cleaning fee: {format_money(booking.cleaning_fee, booking.currency)}")
    lines.append(f"Total paid:   {format_money(booking.total, booking.currency)}")
    return "\n".join(lines)


def _owner(subject: str, text: str, reply_to: str | None = None) -> list[Email]:
    owner = get_settings().owner_email
    return [Email(owner, subject, text, reply_to)] if owner else []


def booking_confirmed(booking: Booking, prop: Property, policy: str) -> list[Email]:
    arrival = (
        f"Address and arrival\n{prop.arrival_details.strip()}\n\n"
        if prop.arrival_details and prop.arrival_details.strip()
        else "We will send the address and arrival instructions before your stay.\n\n"
    )
    guest = Email(
        to=booking.email,
        subject=f"Your stay at {prop.name} is confirmed ({booking.reference})",
        text=(
            f"Hi {booking.first_name},\n\n"
            f"Thank you for booking {prop.name}. Your payment has been received and "
            f"your stay is confirmed.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"{_price_lines(booking)}\n\n"
            f"{arrival}"
            f"Cancellation\n{policy}\n\n"
            f"View or cancel your booking:\n{manage_url(booking)}\n\n"
            f"Keep this link private: anyone who has it can manage the booking.\n\n"
            f"We look forward to welcoming you.\n{prop.name}\n"
        ),
        reply_to=get_settings().owner_email,
    )
    owner = _owner(
        f"New booking {booking.reference}: {format_date(booking.check_in)} "
        f"to {format_date(booking.check_out)}",
        (
            f"A new direct booking has been paid.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"Guest: {booking.first_name} {booking.last_name}\n"
            f"Email: {booking.email}\n"
            f"Phone: {booking.phone}\n"
            + (f"Message: {booking.message}\n" if booking.message else "")
            + f"\n{_price_lines(booking)}\n\n"
            f"Remember to close these dates on the booking platforms if your "
            f"calendars are not linked.\n"
        ),
        reply_to=booking.email,
    )
    return [guest, *owner]


def booking_cancelled(booking: Booking, prop: Property) -> list[Email]:
    if booking.refund_amount:
        refund = (
            f"A refund of {format_money(booking.refund_amount, booking.currency)} is on its "
            f"way to your original payment method. It usually arrives within 5 to 10 "
            f"business days."
        )
    else:
        refund = "Under the cancellation terms of the booking, no refund is due."
    guest = Email(
        to=booking.email,
        subject=f"Your booking at {prop.name} is cancelled ({booking.reference})",
        text=(
            f"Hi {booking.first_name},\n\n"
            f"Your booking at {prop.name} has been cancelled.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"{refund}\n\n"
            f"If you did not expect this, reply to this email.\n{prop.name}\n"
        ),
        reply_to=get_settings().owner_email,
    )
    owner = _owner(
        f"Booking {booking.reference} cancelled",
        (
            f"A direct booking has been cancelled by the {booking.cancelled_by or 'guest'}.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"Guest: {booking.first_name} {booking.last_name} ({booking.email})\n"
            f"Refund: {format_money(booking.refund_amount, booking.currency)}\n"
            + (f"Reason: {booking.cancellation_reason}\n" if booking.cancellation_reason else "")
            + "\nThe dates are open for booking again.\n"
        ),
        reply_to=booking.email,
    )
    return [guest, *owner]


def payment_returned(booking: Booking, prop: Property) -> list[Email]:
    """The guest paid, but too late: the dates had gone to someone else."""
    guest = Email(
        to=booking.email,
        subject=f"We could not confirm your booking at {prop.name} ({booking.reference})",
        text=(
            f"Hi {booking.first_name},\n\n"
            f"Your payment arrived after the hold on your dates had ended, and the dates "
            f"were no longer available. We are sorry.\n\n"
            f"Your payment of {format_money(booking.total, booking.currency)} is being "
            f"refunded in full to your original payment method. It usually arrives within "
            f"5 to 10 business days.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"You are welcome to choose other dates: {get_settings().site_url}/book\n"
            f"{prop.name}\n"
        ),
        reply_to=get_settings().owner_email,
    )
    owner = _owner(
        f"Late payment refunded for {booking.reference}",
        (
            f"A guest paid after their hold had ended and the dates were taken, so the "
            f"payment is being refunded in full.\n\n"
            f"{_stay_lines(booking, prop)}\n\n"
            f"Guest: {booking.first_name} {booking.last_name} ({booking.email})\n"
        ),
    )
    return [guest, *owner]


def refund_failed(booking: Booking, amount: int) -> list[Email]:
    return _owner(
        f"Action needed: refund for {booking.reference} did not go through",
        (
            f"The refund of {format_money(amount, booking.currency)} for booking "
            f"{booking.reference} ({booking.first_name} {booking.last_name}) could not be "
            f'sent.\n\nOpen the booking in the admin and press "Retry refund", or send it '
            f"from your payment provider's dashboard.\n"
        ),
    )


def calendar_conflicts(prop: Property, feed_name: str, conflicts: list[tuple]) -> list[Email]:
    lines = "\n".join(
        f"- Direct booking {reference} ({format_date(check_in)} to {format_date(check_out)}) "
        f"overlaps a {feed_name} reservation from {format_date(start)} to {format_date(end)}"
        for reference, check_in, check_out, start, end in conflicts
    )
    return _owner(
        f"Check the calendar: possible double booking at {prop.name}",
        (
            f"The {feed_name} calendar now shows dates that overlap a confirmed direct "
            f"booking:\n\n{lines}\n\n"
            f"If {feed_name} imports your direct-booking calendar, this may only be your "
            f"own booking shown back to you, and there is nothing to do. Otherwise two "
            f"guests have the same dates: contact them as soon as you can.\n"
        ),
    )


def _deliver(email: Email) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["From"] = settings.email_from
    message["To"] = email.to
    message["Subject"] = email.subject
    if email.reply_to:
        message["Reply-To"] = email.reply_to
    message.set_content(email.text)

    if not settings.smtp_host:
        log.info(
            "Email not sent (no SMTP_HOST). To: %s | %s\n%s", email.to, email.subject, email.text
        )
        return

    if settings.smtp_security == "ssl":
        server = smtplib.SMTP_SSL(
            settings.smtp_host,
            settings.smtp_port,
            timeout=20,
            context=ssl.create_default_context(),
        )
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20)
    with server:
        if settings.smtp_security == "starttls":
            server.starttls(context=ssl.create_default_context())
        if settings.smtp_username and settings.smtp_password:
            server.login(settings.smtp_username, settings.smtp_password.get_secret_value())
        server.send_message(message)


def send_all(emails: list[Email]) -> None:
    """Sends each email. A failure is logged and never raised: a booking that
    has been paid must not fail because the mail server is down."""
    for email in emails:
        try:
            _deliver(email)
        except Exception:
            log.exception("Could not send email %r to %s", email.subject, email.to)


def local_time(value: datetime, prop: Property) -> datetime:
    return value.astimezone(ZoneInfo(prop.timezone))
