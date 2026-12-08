"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { buttonClasses } from "@/components/button";
import { ApiError, bookingApi, currentBooking } from "@/lib/booking/api";
import { checkoutHref, manageBookingHref } from "@/lib/booking/config";
import {
  daysBetween,
  formatDate,
  formatMoment,
  formatMoney,
  formatShortDate,
  formatTime,
  monthOf,
  plural,
} from "@/lib/booking/dates";
import { isValidStay } from "@/lib/booking/selection";
import type {
  Booking,
  Day,
  IsoDate,
  PropertyInfo,
  Quote,
} from "@/lib/booking/types";

import { Loading, Notice } from "./Notice";
import { PriceSummary } from "./PriceSummary";
import { StayCalendar } from "./StayCalendar";

interface Loaded {
  property: PropertyInfo;
  days: Map<IsoDate, Day>;
}

/**
 * The direct-booking form on the Book page: pick dates and guests, see the
 * price, then continue to the guest details.
 */
export function BookingWidget() {
  const [data, setData] = useState<Loaded | "loading" | "unavailable">(
    "loading",
  );
  const [checkIn, setCheckIn] = useState<IsoDate | null>(null);
  const [checkOut, setCheckOut] = useState<IsoDate | null>(null);
  const [guests, setGuests] = useState(2);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [held, setHeld] = useState<Booking | null>(null);
  const [releasing, setReleasing] = useState(false);
  // Changing this reads the calendar again.
  const [version, setVersion] = useState(0);

  // Read the calendar. This runs again whenever the page comes back into
  // view, so a visitor returning to it never sees stale availability.
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      bookingApi.property(controller.signal),
      bookingApi.availability(controller.signal),
    ])
      .then(([property, availability]) => {
        const days = new Map(availability.days.map((day) => [day.date, day]));
        setData(property.is_bookable ? { property, days } : "unavailable");
        setGuests((count) => Math.min(count, property.max_guests));
      })
      .catch(() => {
        if (!controller.signal.aborted) setData("unavailable");
      });
    return () => controller.abort();
  }, [version]);

  // Dates this visitor started paying for and still holds.
  useEffect(() => {
    const saved = currentBooking.get();
    if (!saved) return;
    const controller = new AbortController();
    bookingApi
      .booking(saved.reference, saved.token, controller.signal)
      .then((booking) => setHeld(booking.status === "pending" ? booking : null))
      .catch((error) => {
        if (error instanceof ApiError && error.status === 404) {
          currentBooking.clear();
        }
      });
    return () => controller.abort();
  }, [version]);

  const rules = useMemo(
    () =>
      typeof data === "object"
        ? { days: data.days, maxNights: data.property.max_nights }
        : null,
    [data],
  );
  // A selection only counts while the calendar still allows it.
  const stay =
    rules && checkIn && checkOut && isValidStay(rules, checkIn, checkOut)
      ? { check_in: checkIn, check_out: checkOut, guests }
      : null;
  const stayKey = stay ? `${stay.check_in}|${stay.check_out}|${guests}` : null;

  // Price the stay.
  useEffect(() => {
    if (!stayKey) return;
    const [check_in, check_out, count] = stayKey.split("|");
    const controller = new AbortController();
    bookingApi
      .quote({ check_in, check_out, guests: Number(count) }, controller.signal)
      .then((result) => {
        setQuote(result);
        setQuoteError(null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setQuote(null);
        setQuoteError(
          error instanceof ApiError ? error.message : String(error),
        );
        // Someone else took the dates: show the calendar as it is now.
        if (error instanceof ApiError && error.code === "unavailable") {
          setCheckIn(null);
          setCheckOut(null);
          setVersion((value) => value + 1);
        }
      });
    return () => controller.abort();
  }, [stayKey]);

  if (data === "loading") {
    return (
      <Frame>
        <Loading label="Loading availability…" />
      </Frame>
    );
  }
  if (data === "unavailable" || !rules) {
    return (
      <Frame>
        <Notice title="Online booking is not available right now">
          You can still book on one of the platforms below, or{" "}
          <Link href="/contact" className="font-semibold text-timber underline">
            contact us
          </Link>{" "}
          and we will help.
        </Notice>
      </Frame>
    );
  }

  const { property, days } = data;
  const currentQuote =
    quote &&
    stay &&
    quote.check_in === stay.check_in &&
    quote.check_out === stay.check_out &&
    quote.guests === guests
      ? quote
      : null;
  const openRates = [...days.values()]
    .filter((day) => day.available)
    .map((day) => day.rate);
  const fromRate = openRates.length > 0 ? Math.min(...openRates) : null;
  const minNights =
    (checkIn && days.get(checkIn)?.min_nights) || property.min_nights;

  function choose(newCheckIn: IsoDate | null, newCheckOut: IsoDate | null) {
    setCheckIn(newCheckIn);
    setCheckOut(newCheckOut);
    setQuoteError(null);
  }

  async function release() {
    const saved = currentBooking.get();
    if (!saved) return;
    setReleasing(true);
    try {
      await bookingApi.cancelBooking(saved.reference, saved.token);
    } catch {
      // Already paid, expired or released: the reload below shows which.
    }
    currentBooking.clear();
    setHeld(null);
    setReleasing(false);
    setVersion((value) => value + 1);
  }

  return (
    <Frame>
      {held && (
        <Notice
          title={`We are holding ${formatShortDate(held.check_in)} to ${formatShortDate(held.check_out)} for you`}
          className="mb-8"
        >
          <p>
            Your booking {held.reference} is waiting for payment
            {held.hold_expires_at &&
              ` until ${formatMoment(held.hold_expires_at, { hour: "numeric", minute: "2-digit" })}`}
            . Until then these dates show as unavailable.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {/* The Your booking page finds this booking by itself. */}
            <Link
              href={manageBookingHref}
              className={buttonClasses("primary", "py-2.5")}
            >
              Continue to payment
            </Link>
            <button
              type="button"
              onClick={release}
              disabled={releasing}
              className={buttonClasses("secondary", "py-2.5")}
            >
              {releasing ? "Releasing…" : "Release these dates"}
            </button>
          </div>
        </Notice>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <div>
          <StayCalendar
            rules={rules}
            firstMonth={monthOf(property.today)}
            lastMonth={monthOf(property.last_bookable)}
            checkIn={checkIn}
            checkOut={stay ? checkOut : null}
            onChange={choose}
          />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-5 text-sm">
            <p aria-live="polite" className="text-muted">
              {stay
                ? `${formatDate(stay.check_in)} to ${formatDate(stay.check_out)}`
                : checkIn
                  ? `Now choose your check-out date. The minimum stay is ${plural(minNights, "night")}.`
                  : "Choose your check-in date."}
            </p>
            {checkIn && (
              <button
                type="button"
                onClick={() => choose(null, null)}
                className="font-semibold text-timber underline underline-offset-2 hover:text-timber-dark"
              >
                Clear dates
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">
            Dates crossed out are not available. Check-in is from{" "}
            {formatTime(property.check_in_time)} and check-out by{" "}
            {formatTime(property.check_out_time)}, so you can arrive on the day
            another guest leaves.
          </p>
        </div>

        <aside
          aria-label="Your stay"
          className="rounded-2xl border border-line bg-canvas p-6"
        >
          {fromRate !== null && !stay && (
            <p className="mb-5 text-sm text-muted">
              <span className="font-serif text-2xl font-semibold text-ink">
                From {formatMoney(fromRate, property.currency)}
              </span>{" "}
              a night
            </p>
          )}

          <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white text-sm">
            <div className="border-r border-line p-3">
              <dt className="eyebrow text-muted">Check-in</dt>
              <dd className="mt-1 font-medium">
                {checkIn ? formatShortDate(checkIn) : "Add date"}
              </dd>
            </div>
            <div className="p-3">
              <dt className="eyebrow text-muted">Check-out</dt>
              <dd className="mt-1 font-medium">
                {stay ? formatShortDate(stay.check_out) : "Add date"}
              </dd>
            </div>
          </dl>

          <GuestStepper
            guests={guests}
            max={property.max_guests}
            onChange={setGuests}
          />

          <div className="mt-6" aria-live="polite">
            {quoteError && <Notice tone="error">{quoteError}</Notice>}
            {stay && !currentQuote && !quoteError && (
              <Loading label="Working out the price…" />
            )}
            {currentQuote && (
              <>
                <p className="mb-4 text-sm font-medium">
                  {plural(
                    daysBetween(stay!.check_in, stay!.check_out),
                    "night",
                  )}
                  {", "}
                  {plural(guests, "guest")}
                </p>
                <PriceSummary price={currentQuote} />
              </>
            )}
          </div>

          {currentQuote ? (
            <Link
              href={`${checkoutHref}?check_in=${stay!.check_in}&check_out=${stay!.check_out}&guests=${guests}`}
              className={buttonClasses("primary", "mt-6 w-full")}
            >
              Continue
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className={buttonClasses(
                "primary",
                "mt-6 w-full cursor-not-allowed opacity-50 hover:bg-timber",
              )}
            >
              {stay ? "Continue" : "Choose your dates"}
            </button>
          )}

          <p className="mt-4 text-xs leading-relaxed text-muted">
            You will not be charged yet. {property.cancellation_policy}
          </p>
        </aside>
      </div>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-line bg-white p-5 sm:p-8">
      {children}
    </div>
  );
}

function GuestStepper({
  guests,
  max,
  onChange,
}: {
  guests: number;
  max: number;
  onChange: (guests: number) => void;
}) {
  const button =
    "grid size-9 place-items-center rounded-full border border-line bg-white text-lg leading-none transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-35";
  return (
    <div className="mt-4 flex items-center justify-between gap-4">
      <div>
        <p id="guests-label" className="text-sm font-medium">
          Guests
        </p>
        <p className="text-xs text-muted">Up to {max}, children included</p>
      </div>
      <div
        role="group"
        aria-labelledby="guests-label"
        className="flex items-center gap-3"
      >
        <button
          type="button"
          aria-label="Fewer guests"
          disabled={guests <= 1}
          onClick={() => onChange(guests - 1)}
          className={button}
        >
          −
        </button>
        <output aria-live="polite" className="w-5 text-center tabular-nums">
          {guests}
        </output>
        <button
          type="button"
          aria-label="More guests"
          disabled={guests >= max}
          onClick={() => onChange(guests + 1)}
          className={button}
        >
          +
        </button>
      </div>
    </div>
  );
}
