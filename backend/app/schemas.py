"""The shapes of API requests and responses. Money is in cents."""

import re
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

_CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")


def _single_line(value: str) -> str:
    if _CONTROL_CHARACTERS.search(value):
        raise ValueError("must be a single line of text")
    return value


def _no_control_characters(value: str | None) -> str | None:
    if value is not None and re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", value):
        raise ValueError("contains characters that are not allowed")
    return value


def _blank_to_none(value: str | None) -> str | None:
    return value if value and value.strip() else None


Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
    AfterValidator(_single_line),
]
Label = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=120),
    AfterValidator(_single_line),
]
Phone = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9][0-9 ()\-]{5,23}$"),
]
Email = Annotated[EmailStr, Field(max_length=254), AfterValidator(str.lower)]
Cents = Annotated[int, Field(ge=0, le=100_000_000)]
Percent = Annotated[int, Field(ge=0, le=100)]


class FromRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Public: property, availability, quote ---------------------------------


class PropertyOut(BaseModel):
    slug: str
    name: str
    currency: str
    timezone: str
    max_guests: int
    check_in_time: time
    check_out_time: time
    is_bookable: bool
    min_nights: int
    max_nights: int
    cleaning_fee: int
    weekly_discount_percent: int
    monthly_discount_percent: int
    cancellation_policy: str
    # Today at the property, and the nights open for booking: from
    # first_bookable up to, not including, last_bookable.
    today: date
    first_bookable: date
    last_bookable: date
    # How long dates are held while a guest pays.
    hold_minutes: int


class DayOut(BaseModel):
    date: date
    available: bool
    rate: int
    min_nights: int


class AvailabilityOut(BaseModel):
    start: date
    end: date
    days: list[DayOut]


class StayRequest(BaseModel):
    check_in: date
    check_out: date
    guests: int = Field(ge=1, le=50)


class NightOut(BaseModel):
    date: date
    rate: int


class QuoteOut(BaseModel):
    check_in: date
    check_out: date
    nights: int
    guests: int
    currency: str
    nightly_rates: list[NightOut]
    nightly_total: int
    discount: int
    discount_label: str | None
    cleaning_fee: int
    total: int
    cancellation_policy: str


# --- Public: bookings -------------------------------------------------------


class BookingCreate(StayRequest):
    first_name: Name
    last_name: Name
    email: Email
    phone: Phone
    message: Annotated[
        str | None,
        Field(max_length=1000),
        AfterValidator(_no_control_characters),
        AfterValidator(_blank_to_none),
    ] = None
    # The guest must accept the house rules and cancellation terms.
    agree_to_terms: Literal[True]
    expected_total: Cents


class BookingCreated(BaseModel):
    reference: str
    # Secret for the guest's manage-booking link.
    token: str
    payment_url: str
    hold_expires_at: datetime


class CancellationOut(BaseModel):
    can_cancel: bool
    refund_if_cancelled_now: int
    free_until: datetime | None
    policy: str


class BookingOut(BaseModel):
    """A booking as its guest sees it."""

    reference: str
    property_name: str
    # The property's time zone, for showing deadlines in local time.
    timezone: str
    # pending, confirmed, cancelled or expired.
    status: str
    check_in: date
    check_out: date
    nights: int
    guests: int
    check_in_time: time
    check_out_time: time
    first_name: str
    last_name: str
    email: str
    phone: str
    currency: str
    nightly_rates: list[NightOut]
    nightly_total: int
    discount: int
    discount_label: str | None
    cleaning_fee: int
    total: int
    # Only while pending: where to pay, and until when the dates are held.
    payment_url: str | None
    hold_expires_at: datetime | None
    refund_amount: int
    # none, pending (on its way) or sent.
    refund_status: Literal["none", "pending", "sent"]
    cancellation: CancellationOut
    # Street address and arrival notes: only once the booking is confirmed.
    arrival_details: str | None


class GuestCancelRequest(BaseModel):
    reason: Annotated[str | None, Field(max_length=500), AfterValidator(_blank_to_none)] = None


# --- Admin ------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=200)


class AdminOut(BaseModel):
    email: str


class PropertySettings(FromRow):
    slug: str
    name: str
    timezone: str
    currency: str
    max_guests: int
    check_in_time: time
    check_out_time: time
    is_bookable: bool
    base_nightly_rate: int
    weekend_nightly_rate: int | None
    cleaning_fee: int
    min_nights: int
    max_nights: int
    min_advance_days: int
    max_advance_days: int
    weekly_discount_percent: int
    monthly_discount_percent: int
    free_cancellation_days: int
    late_cancellation_refund_percent: int
    arrival_details: str | None
    # Give this address to the booking platforms to import.
    ical_export_url: str = ""
    cancellation_policy: str = ""


class PropertyUpdate(BaseModel):
    """Any subset of the settings. Fields left out are not changed."""

    name: Label | None = None
    max_guests: int | None = Field(default=None, ge=1, le=50)
    check_in_time: time | None = None
    check_out_time: time | None = None
    is_bookable: bool | None = None
    base_nightly_rate: Cents | None = None
    weekend_nightly_rate: Cents | None = None
    cleaning_fee: Cents | None = None
    min_nights: int | None = Field(default=None, ge=1, le=365)
    max_nights: int | None = Field(default=None, ge=1, le=365)
    min_advance_days: int | None = Field(default=None, ge=0, le=365)
    max_advance_days: int | None = Field(default=None, ge=1, le=730)
    weekly_discount_percent: int | None = Field(default=None, ge=0, le=90)
    monthly_discount_percent: int | None = Field(default=None, ge=0, le=90)
    free_cancellation_days: int | None = Field(default=None, ge=0, le=365)
    late_cancellation_refund_percent: Percent | None = None
    arrival_details: Annotated[
        str | None, Field(max_length=5000), AfterValidator(_no_control_characters)
    ] = None


class DateRange(BaseModel):
    start_date: date
    # The first day after the range, like a check-out date.
    end_date: date

    @model_validator(mode="after")
    def _ordered(self):
        if self.end_date <= self.start_date:
            raise ValueError("The end date must be after the start date")
        if (self.end_date - self.start_date).days > 1100:
            raise ValueError("The range is too long")
        return self


class RateRuleIn(DateRange):
    label: Label
    nightly_rate: int = Field(gt=0, le=100_000_000)
    min_nights: int | None = Field(default=None, ge=1, le=365)


class RateRuleOut(FromRow):
    id: int
    label: str
    start_date: date
    end_date: date
    nightly_rate: int
    min_nights: int | None


class BlockIn(DateRange):
    reason: Annotated[
        str | None,
        StringConstraints(strip_whitespace=True, max_length=255),
        AfterValidator(_blank_to_none),
    ] = None


class BlockOut(FromRow):
    id: int
    start_date: date
    end_date: date
    reason: str | None


class FeedIn(BaseModel):
    name: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
        AfterValidator(_single_line),
    ]
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=1024)]


class FeedOut(FromRow):
    id: int
    name: str
    url: str
    is_active: bool
    last_synced_at: datetime | None
    last_status: str | None
    last_error: str | None
    event_count: int = 0


class FeedSyncOut(BaseModel):
    ok: bool
    event_count: int
    error: str | None
    feed: FeedOut


class PaymentOut(FromRow):
    provider: str
    status: str
    amount: int
    refunded_amount: int
    refund_due: int
    payment_id: str | None


class AdminBookingOut(BaseModel):
    id: int
    reference: str
    status: str
    check_in: date
    check_out: date
    nights: int
    guests: int
    first_name: str
    last_name: str
    email: str
    phone: str
    message: str | None
    currency: str
    nightly_rates: list[NightOut]
    nightly_total: int
    discount: int
    discount_label: str | None
    cleaning_fee: int
    total: int
    refund_amount: int
    created_at: datetime
    confirmed_at: datetime | None
    cancelled_at: datetime | None
    cancelled_by: str | None
    cancellation_reason: str | None
    hold_expires_at: datetime | None
    payment: PaymentOut | None
    # What could still be refunded, and what the booking's terms would
    # refund if it were cancelled now.
    refundable: int
    policy_refund: int
    cancellation_policy: str
    # A platform calendar shows other guests on these dates.
    has_conflict: bool


class AdminCancelRequest(BaseModel):
    # Left out: refund what the booking's terms allow.
    refund_amount: Cents | None = None
    reason: Annotated[str | None, Field(max_length=500), AfterValidator(_blank_to_none)] = None
    notify_guest: bool = True


class CalendarBooking(BaseModel):
    id: int
    reference: str
    status: str
    check_in: date
    check_out: date
    guest_name: str
    guests: int


class CalendarExternal(BaseModel):
    feed_name: str
    start_date: date
    end_date: date
    summary: str | None


class AdminCalendarOut(BaseModel):
    start: date
    end: date
    today: date
    days: list[DayOut]
    bookings: list[CalendarBooking]
    blocks: list[BlockOut]
    external: list[CalendarExternal]
