# havenora

Website for Havenora, a short-stay home in Mambourin, VIC. It is a static
Next.js site that presents the property and links guests to the booking
platforms. The prospectus and development plan live in `docs/`, which is
kept out of git because this repository is public.

Direct booking (a calendar with prices, card payment and an owner's admin) is
built too, as a separate FastAPI and MySQL service in [`backend/`](backend/README.md).
It is off until the site is given the service's address, so the live site
stays as it is until the owner is ready.

## Commands

```bash
pnpm install       # install dependencies
pnpm dev           # start the dev server at http://localhost:3000
pnpm build         # production build
pnpm lint          # ESLint
pnpm format        # format every file with Prettier
pnpm format:check  # check formatting without writing
pnpm photos        # rebuild src/assets/photos from assets-raw/photos
```

## Content

- `src/content/property.ts` holds every property fact the pages show. Details
  still to come from the owner are `null`.
- `src/content/photos.ts` lists the photos with their area and alt text.
- To update the photos, unzip the originals into `assets-raw/photos/`, adjust
  the list in `scripts/process-photos.mjs` if needed, and run `pnpm photos`.
  It renames each photo, removes its metadata, paints out the house number and
  caps the size at 2400 px.

## Direct booking

[`backend/README.md`](backend/README.md) explains how it works, how to run it
on your machine and how to take it live. In short:

```bash
docker compose up -d mysql                             # database
(cd backend && uvicorn app.main:app --reload)          # booking API, after its one-time set-up
echo "BOOKING_API_URL=http://127.0.0.1:8000" >> .env.local
pnpm dev                                               # /book now has the calendar; /admin is the owner's side
```

With `BOOKING_API_URL` set, the Book page shows the booking calendar above the
platform cards, and the site passes every `/api/...` request on to the booking
API, so browsers only ever talk to the site. The pages involved are
`src/app/book`, `src/app/book/checkout`, `src/app/booking` (a guest's own
booking) and `src/app/admin`; their code is in `src/components/booking`,
`src/components/admin` and `src/lib/booking`. Wording that differs once guests
can book here (FAQ answers, the privacy page) is switched by `directBooking`
in `src/lib/booking/config.ts`.

## Settings

Set these in the host's environment variables. All are optional.

- `SITE_URL`: the main address once the domain is connected, for example
  `https://havenora.com.au`. Until it is set, search engines are kept out
  (`robots.txt` blocks them and every page is marked `noindex`), and links in
  metadata use Vercel's production address.
- `NEXT_PUBLIC_GA_ID`: the Google Analytics 4 measurement ID (`G-...`). Set it
  for production only, so previews are not counted. Without it no analytics
  code loads. Every booking link sends a `booking_click` event with a
  `booking_platform` parameter; register that parameter as an event-scoped
  custom dimension in GA4 to report on it.
- `BOOKING_API_URL`: the address of the booking API, for example
  `https://api.havenora.com.au`. Setting it turns direct booking on at the
  next build. Leave it unset to keep the site as platform links only.

## Rules

- **Suburb only.** The street address never goes in the repository: not in
  file names, alt text, page text, metadata or structured data. For direct
  bookings the owner types it into the admin; it is kept in the booking
  database and shown only to guests with a confirmed booking.
- **No prices or secrets in the repository.** Direct-booking prices are set in
  the admin. Keys and passwords go in `.env` files, which git ignores;
  `backend/env.example` lists the settings without real values.
- **Raw photos stay in `assets-raw/`.** It is git-ignored because the original
  file names contain the address. Only renamed, cleaned photos go in
  `src/assets/photos/`.
