"""Database tables.

Conventions used throughout:
- Money is a whole number of cents.
- A date range is [start, end): the end date is the first day *not* included,
  the same way a stay runs from check-in to check-out.
- Timestamps are UTC (see UTCDateTime).
"""

from datetime import date, datetime, time
from enum import StrEnum

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, UTCDateTime, utcnow


class BookingStatus(StrEnum):
    PENDING = "pending"  # dates held, waiting for payment
    CONFIRMED = "confirmed"  # paid
    CANCELLED = "cancelled"  # cancelled after it was confirmed
    EXPIRED = "expired"  # never paid


class PaymentStatus(StrEnum):
    CREATED = "created"  # payment page opened
    PAID = "paid"
    EXPIRED = "expired"  # payment page closed without payment
    REFUND_PENDING = "refund_pending"  # refund owed but not yet sent
    REFUNDED = "refunded"  # refunded in part or in full


def _enum(enum_class: type[StrEnum]) -> Enum:
    # Stored as text, so adding a status later needs no table change.
    return Enum(
        enum_class,
        native_enum=False,
        length=20,
        values_callable=lambda members: [member.value for member in members],
    )


class Property(Base):
    __tablename__ = "properties"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    timezone: Mapped[str] = mapped_column(String(64), default="Australia/Melbourne")
    currency: Mapped[str] = mapped_column(String(3), default="AUD")
    max_guests: Mapped[int] = mapped_column(Integer)
    check_in_time: Mapped[time] = mapped_column(Time)
    check_out_time: Mapped[time] = mapped_column(Time)

    # Off until the owner has set the prices.
    is_bookable: Mapped[bool] = mapped_column(Boolean, default=False)

    base_nightly_rate: Mapped[int] = mapped_column(Integer, default=0)
    # Friday and Saturday nights. Empty means the base rate.
    weekend_nightly_rate: Mapped[int | None] = mapped_column(Integer)
    cleaning_fee: Mapped[int] = mapped_column(Integer, default=0)
    min_nights: Mapped[int] = mapped_column(Integer, default=2)
    max_nights: Mapped[int] = mapped_column(Integer, default=28)
    # Earliest check-in, in days from today (1 = tomorrow).
    min_advance_days: Mapped[int] = mapped_column(Integer, default=1)
    # How far ahead the calendar is open.
    max_advance_days: Mapped[int] = mapped_column(Integer, default=365)
    # Taken off the nightly charges for stays of 7+ and 28+ nights.
    weekly_discount_percent: Mapped[int] = mapped_column(Integer, default=0)
    monthly_discount_percent: Mapped[int] = mapped_column(Integer, default=0)

    # Full refund when cancelled at least this many days before check-in.
    free_cancellation_days: Mapped[int] = mapped_column(Integer, default=7)
    # Share of the total refunded after that, up to check-in.
    late_cancellation_refund_percent: Mapped[int] = mapped_column(Integer, default=0)

    # Street address and arrival notes. Shown only to guests with a confirmed
    # booking, and never kept anywhere in the repository.
    arrival_details: Mapped[str | None] = mapped_column(Text)
    # Secret in the address of the calendar feed the platforms import.
    ical_export_token: Mapped[str] = mapped_column(String(64))

    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class RateRule(Base):
    """A price for particular dates, such as school holidays, that replaces
    the base and weekend rates."""

    __tablename__ = "rate_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"))
    label: Mapped[str] = mapped_column(String(120))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    nightly_rate: Mapped[int] = mapped_column(Integer)
    # Applies to stays that check in during the rule. Empty means the default.
    min_nights: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    __table_args__ = (Index("ix_rate_rules_property_dates", "property_id", "start_date"),)


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(primary_key=True)
    # What the guest quotes, for example HVN-7K3M9Q.
    reference: Mapped[str] = mapped_column(String(16), unique=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"))
    status: Mapped[BookingStatus] = mapped_column(_enum(BookingStatus))

    check_in: Mapped[date] = mapped_column(Date)
    check_out: Mapped[date] = mapped_column(Date)
    guests: Mapped[int] = mapped_column(Integer)

    first_name: Mapped[str] = mapped_column(String(80))
    last_name: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), index=True)
    phone: Mapped[str] = mapped_column(String(32))
    message: Mapped[str | None] = mapped_column(Text)

    # The price agreed at the time of booking. Later rate changes never
    # alter it.
    currency: Mapped[str] = mapped_column(String(3))
    nightly_total: Mapped[int] = mapped_column(Integer)
    discount: Mapped[int] = mapped_column(Integer, default=0)
    discount_label: Mapped[str | None] = mapped_column(String(80))
    cleaning_fee: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer)
    # [{"date": "2027-01-13", "rate": 28000}, ...]
    nightly_rates: Mapped[list[dict]] = mapped_column(JSON)

    # The cancellation terms in force when the booking was made. Changing the
    # property's policy later does not change them.
    free_cancellation_days: Mapped[int] = mapped_column(Integer)
    late_cancellation_refund_percent: Mapped[int] = mapped_column(Integer)

    # Mixed into the guest's manage-booking link (see security.booking_token).
    token_salt: Mapped[str] = mapped_column(String(32))
    # While pending: when the unpaid dates are released.
    hold_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    cancelled_by: Mapped[str | None] = mapped_column(String(20))  # guest, admin or system
    cancellation_reason: Mapped[str | None] = mapped_column(String(500))
    refund_amount: Mapped[int] = mapped_column(Integer, default=0)

    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

    # Named `prop` because `property` is a Python built-in, used just below.
    prop: Mapped[Property] = relationship()
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="booking", order_by="Payment.id"
    )

    __table_args__ = (
        Index("ix_bookings_property_dates", "property_id", "check_in", "check_out"),
        Index("ix_bookings_property_status", "property_id", "status"),
    )

    @property
    def night_count(self) -> int:
        return (self.check_out - self.check_in).days

    @property
    def payment(self) -> "Payment | None":
        """The payment that counts: the paid one, else the latest attempt."""
        for payment in self.payments:
            if payment.status in (
                PaymentStatus.PAID,
                PaymentStatus.REFUND_PENDING,
                PaymentStatus.REFUNDED,
            ):
                return payment
        return self.payments[-1] if self.payments else None


class BookingNight(Base):
    """One row per night of every booking that holds its dates.

    The primary key makes a double booking impossible: the database refuses a
    second row for the same property and night, whatever the application
    does. Rows are removed when a booking is cancelled or its hold expires.
    """

    __tablename__ = "booking_nights"

    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"), primary_key=True)
    night: Mapped[date] = mapped_column(Date, primary_key=True)
    booking_id: Mapped[int] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE"), index=True
    )


class Block(Base):
    """Dates the owner has closed, for example for their own use."""

    __tablename__ = "blocks"

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    reason: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    __table_args__ = (Index("ix_blocks_property_dates", "property_id", "start_date", "end_date"),)


class CalendarFeed(Base):
    """An iCal address exported by a booking platform. Its events close the
    same dates here, so a stay booked elsewhere cannot be booked again."""

    __tablename__ = "calendar_feeds"

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(80))
    url: Mapped[str] = mapped_column(String(1024))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    last_status: Mapped[str | None] = mapped_column(String(20))  # ok or error
    last_error: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    events: Mapped[list["ExternalEvent"]] = relationship(
        back_populates="feed", cascade="all, delete-orphan"
    )


class ExternalEvent(Base):
    """A reservation or closed period read from a calendar feed."""

    __tablename__ = "external_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    feed_id: Mapped[int] = mapped_column(ForeignKey("calendar_feeds.id", ondelete="CASCADE"))
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"))
    uid: Mapped[str] = mapped_column(String(255))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    summary: Mapped[str | None] = mapped_column(String(255))

    feed: Mapped[CalendarFeed] = relationship(back_populates="events")

    __table_args__ = (
        Index("ix_external_events_property_dates", "property_id", "start_date", "end_date"),
        Index("ix_external_events_feed", "feed_id"),
    )


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), index=True)
    provider: Mapped[str] = mapped_column(String(20))
    # The provider's id for the payment page (Stripe: a Checkout Session).
    session_id: Mapped[str] = mapped_column(String(255), unique=True)
    # The provider's id for the money once paid (Stripe: a PaymentIntent).
    payment_id: Mapped[str | None] = mapped_column(String(255))
    checkout_url: Mapped[str] = mapped_column(Text)
    amount: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3))
    status: Mapped[PaymentStatus] = mapped_column(_enum(PaymentStatus))
    refunded_amount: Mapped[int] = mapped_column(Integer, default=0)
    # Still to be sent back to the guest while status is refund_pending.
    refund_due: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

    booking: Mapped[Booking] = relationship(back_populates="payments")


class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
