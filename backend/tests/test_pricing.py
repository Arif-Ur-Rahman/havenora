from datetime import date, time

from app.models import Property, RateRule
from app.services.pricing import build_quote, min_nights_for, nightly_rate, percent_of

# Monday 4 January 2027: the 8th is a Friday, the 9th a Saturday.
MONDAY = date(2027, 1, 4)
FRIDAY = date(2027, 1, 8)
SATURDAY = date(2027, 1, 9)
SUNDAY = date(2027, 1, 10)


def make_property(**overrides) -> Property:
    values = dict(
        id=1,
        slug="home",
        name="Home",
        timezone="Australia/Melbourne",
        currency="AUD",
        max_guests=8,
        check_in_time=time(15),
        check_out_time=time(10),
        is_bookable=True,
        base_nightly_rate=20_000,
        weekend_nightly_rate=30_000,
        cleaning_fee=15_000,
        min_nights=2,
        max_nights=28,
        weekly_discount_percent=0,
        monthly_discount_percent=0,
    )
    return Property(**{**values, **overrides})


def rule(rule_id: int, start: date, end: date, rate: int, min_nights=None) -> RateRule:
    return RateRule(
        id=rule_id,
        property_id=1,
        label="rule",
        start_date=start,
        end_date=end,
        nightly_rate=rate,
        min_nights=min_nights,
    )


def test_weekend_nights_are_friday_and_saturday():
    prop = make_property()
    assert nightly_rate(prop, [], MONDAY) == 20_000
    assert nightly_rate(prop, [], FRIDAY) == 30_000
    assert nightly_rate(prop, [], SATURDAY) == 30_000
    assert nightly_rate(prop, [], SUNDAY) == 20_000


def test_no_weekend_rate_means_the_base_rate():
    assert nightly_rate(make_property(weekend_nightly_rate=None), [], SATURDAY) == 20_000


def test_a_rule_replaces_base_and_weekend_rates_and_ends_before_its_end_date():
    prop = make_property()
    rules = [rule(1, FRIDAY, SUNDAY, 45_000)]
    assert nightly_rate(prop, rules, FRIDAY) == 45_000
    assert nightly_rate(prop, rules, SATURDAY) == 45_000
    assert nightly_rate(prop, rules, SUNDAY) == 20_000


def test_the_shortest_rule_wins_then_the_newest():
    prop = make_property()
    season = rule(1, date(2026, 12, 20), date(2027, 2, 1), 40_000)
    long_weekend = rule(2, FRIDAY, SUNDAY, 55_000)
    assert nightly_rate(prop, [season, long_weekend], SATURDAY) == 55_000
    assert nightly_rate(prop, [season, long_weekend], MONDAY) == 40_000

    older = rule(3, FRIDAY, SUNDAY, 50_000)
    newer = rule(4, FRIDAY, SUNDAY, 60_000)
    assert nightly_rate(prop, [older, newer], FRIDAY) == 60_000


def test_quote_adds_nights_and_cleaning_fee():
    quote = build_quote(make_property(), [], FRIDAY, date(2027, 1, 11))  # Fri, Sat, Sun
    assert [night.rate for night in quote.nights] == [30_000, 30_000, 20_000]
    assert quote.nightly_total == 80_000
    assert quote.discount == 0
    assert quote.total == 95_000


def test_weekly_discount_applies_to_nights_only():
    prop = make_property(weekly_discount_percent=10)
    quote = build_quote(prop, [], MONDAY, date(2027, 1, 11))  # 7 nights, 2 at the weekend
    assert quote.nightly_total == 5 * 20_000 + 2 * 30_000
    assert quote.discount == 16_000
    assert quote.total == 160_000 - 16_000 + 15_000
    assert "7+" in quote.discount_label


def test_monthly_discount_replaces_the_weekly_one():
    prop = make_property(weekly_discount_percent=10, monthly_discount_percent=25)
    quote = build_quote(prop, [], MONDAY, date(2027, 2, 1))  # 28 nights
    assert quote.night_count == 28
    assert quote.discount == percent_of(quote.nightly_total, 25)

    six_nights = build_quote(prop, [], MONDAY, date(2027, 1, 10))
    assert six_nights.discount == 0 and six_nights.discount_label is None


def test_percentages_round_to_the_nearest_cent():
    assert percent_of(999, 50) == 500  # 499.5 rounds up
    assert percent_of(333, 10) == 33
    assert percent_of(335, 10) == 34


def test_minimum_stay_comes_from_the_rule_on_the_check_in_date():
    prop = make_property(min_nights=2)
    rules = [rule(1, FRIDAY, SUNDAY, 45_000, min_nights=3), rule(2, MONDAY, FRIDAY, 25_000)]
    assert min_nights_for(prop, rules, FRIDAY) == 3
    assert min_nights_for(prop, rules, MONDAY) == 2  # that rule sets no minimum
    assert min_nights_for(prop, rules, SUNDAY) == 2
