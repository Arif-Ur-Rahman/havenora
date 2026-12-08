# Havenora booking API

Direct booking for the Havenora website: guests pick dates on the site's Book
page, pay by card, and get a confirmation by email. Built with FastAPI and
MySQL. The website (the Next.js app in the folder above) shows the pages; this
service holds the calendar, the prices and the bookings.

## How a booking works

1. The Book page asks the API which nights are free and what a stay costs.
2. The guest enters their details. The API **holds the dates** and opens a
   payment page (Stripe Checkout). The hold lasts `HOLD_MINUTES`.
3. Stripe tells the API when the payment succeeds (a webhook). The booking is
   **confirmed**, and the guest and the owner are emailed.
4. If the guest does not pay, the hold runs out and the dates open again.
5. The guest's email has a private link to view or cancel the booking. A
   cancellation is refunded according to the terms the booking was made
   under.

### Why a night cannot be booked twice

- Every change to the calendar first locks the property's row in MySQL, so
  two guests booking at the same moment are handled one after the other.
- Each held night is a row in `booking_nights`, whose primary key is
  (property, night). The database itself refuses a second booking of a night.
- `tests/test_booking_flow.py` books the same nights from ten threads at once
  and checks that exactly one succeeds.

This covers bookings made **on this site**. Nights booked on Airbnb and the
other platforms only close here once their calendars are linked (see
[Calendars](#calendars-with-the-booking-platforms)).

## Run it on your machine

You need Python 3.12 and Docker.

```bash
# from the project root: MySQL on port 3307
docker compose up -d mysql

cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp env.example .env

alembic upgrade head                 # create the tables
python -m app.cli setup              # create the property (booking closed, no prices)
python -m app.cli create-admin you@example.com
python -m app.cli demo-prices        # example prices, so there is something to book

uvicorn app.main:app --reload        # http://localhost:8000/api/docs
```

Then, in the project root, tell the website where the API is and start it:

```bash
echo "BOOKING_API_URL=http://127.0.0.1:8000" >> .env.local
pnpm dev
```

`SITE_URL` in `backend/.env` must be the address the website runs on
(`http://localhost:3000` unless `pnpm dev` picked another port).

With `PAYMENT_PROVIDER=mock` the "payment page" is a stand-in with a Pay
button. No card is needed and no money moves. Emails are written to the API's
log instead of being sent.

- Book a stay: http://localhost:3000/book
- Owner's admin: http://localhost:3000/admin

## Tests

```bash
docker compose --profile test up -d   # MySQL and Stripe's mock server
cd backend && pytest
ruff check . && ruff format --check .
```

The tests use their own database (`havenora_test`) on the same MySQL, built
with the real migrations. They run against MySQL, not SQLite, because the
locking they check is MySQL's. The Stripe tests send their requests to
[stripe-mock](https://github.com/stripe/stripe-mock), which rejects any
request the real Stripe API would reject for its shape; they are skipped if
it is not running.

## Settings

Everything is set through environment variables, listed with their meaning in
[`env.example`](env.example). With `ENVIRONMENT=production` the API refuses
to start with a weak `SECRET_KEY`, the mock payment provider, or a `SITE_URL`
that is not `https://`.

## The owner's admin

`/admin` on the website. Sign-ins are created on the server with
`python -m app.cli create-admin EMAIL`; running it again resets the password.

- **Bookings**: search, see the guest's details and payment, cancel and
  refund, re-send a confirmation.
- **Calendar**: every night and who has it; close dates to guests.
- **Prices and rules**: nightly and weekend rates, cleaning fee, discounts
  for long stays, minimum stay, cancellation terms, and the address and
  arrival notes that confirmed guests receive.
- **Platform calendars**: the links described next.

The street address is entered in the admin and lives only in the database. It
must never be put in this repository, which is public.

## Calendars with the booking platforms

The home is also listed on MadeComfy, Airbnb, Vrbo, Booking.com and Belvilla.
Calendars are linked with iCal, the format all of them support:

- **Platforms to this site**: add each platform's calendar address in the
  admin. Its reservations close the same nights here. They are re-read every
  `CALENDAR_SYNC_MINUTES`.
- **This site to the platforms**: the admin shows one calendar address
  listing direct bookings and closed dates (no guest names). Give it to each
  platform, or to the property manager, to import.

iCal is refreshed on a timer by both sides, not instantly, so a short window
for a double booking always remains. If a platform's calendar shows nights
that overlap a confirmed direct booking, the owner is emailed and the booking
is flagged in the admin.

## Going live

1. **Database**: a MySQL 8 database, and `DATABASE_URL` pointing at it.
2. **API**: run the `Dockerfile` in this folder on any host that runs
   containers. Set every value in `env.example`, with
   `ENVIRONMENT=production` and a long random `SECRET_KEY`.
3. **Stripe**: set `PAYMENT_PROVIDER=stripe` and `STRIPE_SECRET_KEY`. In the
   Stripe dashboard add a webhook endpoint for
   `https://<site>/api/payments/stripe/webhook` with the events
   `checkout.session.completed` and `checkout.session.expired`, and put its
   signing secret in `STRIPE_WEBHOOK_SECRET`. Start with Stripe's test keys
   and a test card, and switch to live keys once a test booking, a
   cancellation and its refund have all worked.
4. **Email**: SMTP details, `EMAIL_FROM` and `OWNER_EMAIL`.
5. **Website**: set `BOOKING_API_URL` to the API's address in the website's
   hosting settings and redeploy it. Set `TRUST_PROXY_HEADERS=true` on the
   API, since guests now reach it through the website.
6. **First run**: `python -m app.cli setup` and
   `python -m app.cli create-admin EMAIL` on the server. Then, in the admin:
   set the prices and rules, enter the address and arrival notes, link the
   platform calendars, and tick "Open for online booking".

Until step 5 the public website is unchanged: it shows the booking platforms
only.

## What is not built yet

- Guest ID checks, security deposits and promo codes.
- Changing the dates of an existing booking (cancel and re-book instead).
- More than one property. The tables and API paths already carry a property,
  so a second home is new rows rather than a redesign, but the admin and the
  Book page assume one.
- Running several API processes. The login and booking rate limits count in
  memory, so they are per process.

## Layout

```
app/
  main.py            the FastAPI app
  config.py          settings
  models.py          database tables
  schemas.py         request and response shapes
  routers/           public.py (guests), payments.py (webhooks), admin.py (owner)
  services/
    availability.py  which nights are free; is this stay allowed
    pricing.py       what a stay costs
    bookings.py      hold, confirm, expire, cancel, refund
    payments.py      Stripe, and the stand-in used in development
    ical.py          calendar import and export
    emails.py        messages to guests and the owner
    scheduler.py     expired holds and calendar sync, on a timer
  cli.py             set-up commands
alembic/             database migrations
tests/
```
