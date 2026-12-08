"""What a stay costs. Pure functions: no database access.

A night's rate is, in order: the rate rule covering that night, else the
weekend rate on Friday and Saturday nights, else the base rate. Stays of 7 or
more nights, or 28 or more, can earn a discount on the nightly charges. The
cleaning fee is added once and is never discounted.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from ..models import Property, RateRule

WEEKEND_NIGHTS = (4, 5)  # Friday and Saturday, as date.weekday()
WEEKLY_NIGHTS = 7
MONTHLY_NIGHTS = 28


@dataclass(frozen=True)
class NightRate:
    night: date
    rate: int


@dataclass(frozen=True)
class Quote:
    check_in: date
    check_out: date
    currency: str
    nights: tuple[NightRate, ...]
    nightly_total: int
    discount: int
    discount_label: str | None
    cleaning_fee: int
    total: int

    @property
    def night_count(self) -> int:
        return len(self.nights)


def each_night(start: date, end: date):
    """The nights of a stay: every date from start up to, not including, end."""
    for offset in range((end - start).days):
        yield start + timedelta(days=offset)


def rule_for(rules: Sequence[RateRule], night: date) -> RateRule | None:
    """The rule that prices a night. When several cover it, the shortest wins
    (a long weekend inside a season), then the newest."""
    covering = [rule for rule in rules if rule.start_date <= night < rule.end_date]
    if not covering:
        return None
    return min(covering, key=lambda rule: ((rule.end_date - rule.start_date).days, -rule.id))


def nightly_rate(prop: Property, rules: Sequence[RateRule], night: date) -> int:
    rule = rule_for(rules, night)
    if rule is not None:
        return rule.nightly_rate
    if night.weekday() in WEEKEND_NIGHTS and prop.weekend_nightly_rate is not None:
        return prop.weekend_nightly_rate
    return prop.base_nightly_rate


def min_nights_for(prop: Property, rules: Sequence[RateRule], check_in: date) -> int:
    """The shortest stay allowed when checking in on a date."""
    rule = rule_for(rules, check_in)
    if rule is not None and rule.min_nights is not None:
        return rule.min_nights
    return prop.min_nights


def percent_of(amount: int, percent: int) -> int:
    """A percentage of an amount in cents, rounded to the nearest cent."""
    return (amount * percent + 50) // 100


def build_quote(
    prop: Property, rules: Sequence[RateRule], check_in: date, check_out: date
) -> Quote:
    nights = tuple(
        NightRate(night, nightly_rate(prop, rules, night))
        for night in each_night(check_in, check_out)
    )
    nightly_total = sum(night.rate for night in nights)

    discount, discount_label = 0, None
    if len(nights) >= MONTHLY_NIGHTS and prop.monthly_discount_percent > 0:
        discount = percent_of(nightly_total, prop.monthly_discount_percent)
        discount_label = f"{prop.monthly_discount_percent}% off stays of {MONTHLY_NIGHTS}+ nights"
    elif len(nights) >= WEEKLY_NIGHTS and prop.weekly_discount_percent > 0:
        discount = percent_of(nightly_total, prop.weekly_discount_percent)
        discount_label = f"{prop.weekly_discount_percent}% off stays of {WEEKLY_NIGHTS}+ nights"

    return Quote(
        check_in=check_in,
        check_out=check_out,
        currency=prop.currency,
        nights=nights,
        nightly_total=nightly_total,
        discount=discount,
        discount_label=discount_label,
        cleaning_fee=prop.cleaning_fee,
        total=nightly_total - discount + prop.cleaning_fee,
    )
