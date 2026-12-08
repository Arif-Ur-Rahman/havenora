"""Set-up commands.  Run from backend/ as:  python -m app.cli <command>

setup                 Create the property record. Safe to run again.
create-admin EMAIL    Create an owner sign-in, or reset its password.
demo-prices           Fill in example prices and open booking. Development only.
sync-calendars        Read every linked platform calendar now.
"""

import argparse
import getpass
import secrets
import sys
from datetime import time

from sqlalchemy import select

from .config import get_settings
from .db import get_sessionmaker, utcnow
from .models import AdminUser, CalendarFeed, Property
from .security import hash_password
from .services.ical import sync_feed

DEFAULT_SLUG = "havenora"


def setup() -> None:
    """Creates the property with booking switched off and no prices. The
    owner sets the prices in the admin and then opens booking."""
    with get_sessionmaker()() as db:
        if db.scalars(select(Property).where(Property.slug == DEFAULT_SLUG)).first():
            print(f"Property '{DEFAULT_SLUG}' already exists. Nothing to do.")
            return
        db.add(
            Property(
                slug=DEFAULT_SLUG,
                name="Havenora",
                timezone="Australia/Melbourne",
                currency="AUD",
                max_guests=8,
                check_in_time=time(15, 0),
                check_out_time=time(10, 0),
                is_bookable=False,
                ical_export_token=secrets.token_urlsafe(32),
            )
        )
        db.commit()
        print(f"Created property '{DEFAULT_SLUG}'. Booking stays closed until prices are set.")


def create_admin(email: str, password: str | None) -> None:
    email = email.strip().lower()
    if password is None:
        password = getpass.getpass("Password (at least 12 characters): ")
        if password != getpass.getpass("Repeat password: "):
            sys.exit("The passwords do not match.")
    if len(password) < 12:
        sys.exit("The password must be at least 12 characters.")

    with get_sessionmaker()() as db:
        admin = db.scalars(select(AdminUser).where(AdminUser.email == email)).first()
        if admin is None:
            db.add(AdminUser(email=email, password_hash=hash_password(password)))
            print(f"Created sign-in for {email}.")
        else:
            admin.password_hash = hash_password(password)
            admin.is_active = True
            print(f"Password reset for {email}. Older sessions are signed out.")
        db.commit()


def demo_prices() -> None:
    if get_settings().is_production:
        sys.exit("demo-prices is for development only.")
    with get_sessionmaker()() as db:
        prop = db.scalars(select(Property).where(Property.slug == DEFAULT_SLUG)).first()
        if prop is None:
            sys.exit("Run `python -m app.cli setup` first.")
        prop.base_nightly_rate = 28_000
        prop.weekend_nightly_rate = 34_000
        prop.cleaning_fee = 15_000
        prop.min_nights = 2
        prop.weekly_discount_percent = 10
        prop.free_cancellation_days = 7
        prop.late_cancellation_refund_percent = 50
        prop.is_bookable = True
        db.commit()
        print("Example prices set and booking opened. These are not the real prices.")


def sync_calendars() -> None:
    with get_sessionmaker()() as db:
        for feed_id in db.scalars(select(CalendarFeed.id)).all():
            result = sync_feed(db, feed_id, utcnow())
            outcome = f"{result.event_count} events" if result.ok else f"failed: {result.error}"
            print(f"{result.feed_name}: {outcome}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("setup")
    admin = commands.add_parser("create-admin")
    admin.add_argument("email")
    admin.add_argument(
        "--password-stdin", action="store_true", help="read the password from standard input"
    )
    commands.add_parser("demo-prices")
    commands.add_parser("sync-calendars")
    args = parser.parse_args()

    if args.command == "setup":
        setup()
    elif args.command == "create-admin":
        create_admin(args.email, sys.stdin.readline().strip() if args.password_stdin else None)
    elif args.command == "demo-prices":
        demo_prices()
    elif args.command == "sync-calendars":
        sync_calendars()


if __name__ == "__main__":
    main()
