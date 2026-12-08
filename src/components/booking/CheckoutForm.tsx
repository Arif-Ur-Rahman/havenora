"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { buttonClasses } from "@/components/button";
import { bookHref } from "@/components/navigation";
import { ApiError, bookingApi, currentBooking } from "@/lib/booking/api";
import {
  formatDate,
  formatMoney,
  formatTime,
  isIsoDate,
  plural,
} from "@/lib/booking/dates";
import type {
  GuestDetails,
  PropertyInfo,
  Quote,
  Stay,
} from "@/lib/booking/types";

import { Loading, Notice } from "./Notice";
import { PriceSummary } from "./PriceSummary";

const emptyGuest: GuestDetails = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  message: "",
};

/** The stay named in the page address, if it is well formed. */
function stayFrom(params: URLSearchParams): Stay | null {
  const check_in = params.get("check_in");
  const check_out = params.get("check_out");
  const guests = Number(params.get("guests"));
  if (!isIsoDate(check_in) || !isIsoDate(check_out)) return null;
  if (!Number.isInteger(guests) || guests < 1) return null;
  return { check_in, check_out, guests };
}

/**
 * Second step of a direct booking: the guest's details, then on to the
 * payment page. Submitting holds the dates while the guest pays.
 */
export function CheckoutForm() {
  const params = useSearchParams();
  const stay = stayFrom(params);
  const stayKey = stay
    ? `${stay.check_in}|${stay.check_out}|${stay.guests}`
    : null;

  const [quote, setQuote] = useState<Quote | null>(null);
  const [property, setProperty] = useState<PropertyInfo | null>(null);
  // Why the stay cannot be booked at all, as opposed to a form mistake.
  const [blocked, setBlocked] = useState<string | null>(null);
  const [guest, setGuest] = useState(emptyGuest);
  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [priceChanged, setPriceChanged] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!stayKey) return;
    const [check_in, check_out, guests] = stayKey.split("|");
    const controller = new AbortController();
    Promise.all([
      bookingApi.quote(
        { check_in, check_out, guests: Number(guests) },
        controller.signal,
      ),
      bookingApi.property(controller.signal),
    ])
      .then(([newQuote, newProperty]) => {
        setQuote(newQuote);
        setProperty(newProperty);
        setBlocked(null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setQuote(null);
        setBlocked(error instanceof ApiError ? error.message : String(error));
      });
    return () => controller.abort();
  }, [stayKey]);

  // Coming back from the payment page with the browser's Back button
  // restores this page as it was left: make the button usable again.
  useEffect(() => {
    const reset = () => setSubmitting(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  if (!stay) {
    return (
      <Notice title="No dates chosen">
        <Link href={bookHref} className="font-semibold text-timber underline">
          Choose your dates
        </Link>{" "}
        to start a booking.
      </Notice>
    );
  }
  if (blocked) {
    return (
      <Notice tone="error" title="These dates cannot be booked">
        <p>{blocked}</p>
        <Link
          href={bookHref}
          className={buttonClasses("secondary", "mt-4 py-2.5")}
        >
          Choose other dates
        </Link>
      </Notice>
    );
  }
  if (!quote || !property) return <Loading label="Loading your booking…" />;

  function update(field: keyof GuestDetails, value: string) {
    setGuest((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || !stay || !quote) return;
    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const created = await bookingApi.createBooking(stay, guest, quote.total);
      const paymentPage = new URL(created.payment_url, window.location.href);
      if (!["https:", "http:"].includes(paymentPage.protocol)) {
        throw new ApiError(
          502,
          "payment_unavailable",
          "The payment page could not be opened.",
        );
      }
      currentBooking.set({
        reference: created.reference,
        token: created.token,
      });
      // Left "submitting" on purpose: the browser is leaving for the payment page.
      window.location.assign(paymentPage);
    } catch (error) {
      setSubmitting(false);
      if (!(error instanceof ApiError)) {
        setFormError("Something went wrong. Please try again.");
        return;
      }
      if (error.code === "price_changed") {
        // Show the new price and let the guest decide.
        try {
          setQuote(await bookingApi.quote(stay));
          setPriceChanged(true);
        } catch (quoteError) {
          setBlocked(
            quoteError instanceof ApiError ? quoteError.message : error.message,
          );
        }
      } else if (["unavailable", "not_bookable"].includes(error.code)) {
        setBlocked(error.message);
      } else {
        setFieldErrors(error.fields);
        setFormError(error.message);
        // Take the guest to the first field that needs fixing.
        const first = Object.keys(error.fields)[0];
        if (first) document.getElementById(first)?.focus();
      }
    }
  }

  const total = formatMoney(quote.total, quote.currency);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
      <form onSubmit={submit} noValidate={false} className="order-2 lg:order-1">
        <h2 className="font-serif text-2xl font-semibold tracking-tight">
          Your details
        </h2>
        <p className="mt-2 text-sm text-muted">
          We use these to confirm your booking and to send the address and
          arrival instructions.
        </p>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field
            label="First name"
            name="first_name"
            autoComplete="given-name"
            value={guest.first_name}
            error={fieldErrors.first_name}
            onChange={update}
          />
          <Field
            label="Last name"
            name="last_name"
            autoComplete="family-name"
            value={guest.last_name}
            error={fieldErrors.last_name}
            onChange={update}
          />
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            hint="Your confirmation is sent here."
            value={guest.email}
            error={fieldErrors.email}
            onChange={update}
          />
          <Field
            label="Mobile number"
            name="phone"
            type="tel"
            autoComplete="tel"
            hint="With the country code if it is not Australian."
            value={guest.phone}
            error={fieldErrors.phone}
            onChange={update}
          />
        </div>

        <div className="mt-5">
          <label htmlFor="message" className="block text-sm font-medium">
            Anything we should know?{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="message"
            name="message"
            rows={3}
            maxLength={1000}
            value={guest.message}
            onChange={(event) => update("message", event.target.value)}
            aria-invalid={Boolean(fieldErrors.message)}
            aria-describedby={fieldErrors.message ? "message-error" : undefined}
            className={inputClasses}
          />
          {fieldErrors.message && (
            <p id="message-error" className="mt-1.5 text-sm text-timber">
              {fieldErrors.message}
            </p>
          )}
        </div>

        <div className="mt-8 rounded-2xl border border-line bg-white p-5">
          <h3 className="font-medium">Cancellation</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {quote.cancellation_policy}
          </p>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="agree_to_terms"
              required
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-timber"
            />
            <span>
              I agree to the{" "}
              <Link
                href="/faq"
                target="_blank"
                className="font-semibold text-timber underline underline-offset-2"
              >
                house rules
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>{" "}
              and the cancellation terms above.
            </span>
          </label>
        </div>

        {priceChanged && (
          <Notice title="The price has changed" className="mt-6">
            The total for these dates is now {total}. Check it and continue if
            you are happy with it.
          </Notice>
        )}
        {formError && (
          <Notice tone="error" className="mt-6">
            {formError}
          </Notice>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={buttonClasses(
            "primary",
            "mt-6 w-full disabled:cursor-wait disabled:opacity-60 sm:w-auto",
          )}
        >
          {submitting
            ? "Opening the payment page…"
            : `Continue to payment · ${total}`}
        </button>
        <p className="mt-4 max-w-xl text-xs leading-relaxed text-muted">
          You pay on a secure page run by our payment provider: we never see
          your card details. Your dates are held for {property.hold_minutes}{" "}
          minutes while you pay, and the booking is confirmed once the payment
          goes through.
        </p>
      </form>

      <aside
        aria-label="Your stay"
        className="order-1 h-fit rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-24 lg:order-2"
      >
        <h2 className="font-serif text-xl font-semibold">{property.name}</h2>
        <dl className="mt-4 space-y-3 border-b border-line pb-5 text-sm">
          <div>
            <dt className="eyebrow text-muted">Check-in</dt>
            <dd className="mt-1">
              {formatDate(quote.check_in)}, from{" "}
              {formatTime(property.check_in_time)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">Check-out</dt>
            <dd className="mt-1">
              {formatDate(quote.check_out)}, by{" "}
              {formatTime(property.check_out_time)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">Guests</dt>
            <dd className="mt-1">
              {plural(quote.guests, "guest")}, {plural(quote.nights, "night")}
            </dd>
          </div>
        </dl>
        <div className="mt-5">
          <PriceSummary price={quote} />
        </div>
        <Link
          href={bookHref}
          className="mt-5 inline-block text-sm font-semibold text-timber underline underline-offset-2 hover:text-timber-dark"
        >
          Change dates or guests
        </Link>
      </aside>
    </div>
  );
}

const inputClasses =
  "mt-1.5 block w-full rounded-xl border border-ink/20 bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 focus:border-timber aria-invalid:border-timber";

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  hint,
  value,
  error,
  onChange,
}: {
  label: string;
  name: keyof GuestDetails;
  type?: string;
  autoComplete: string;
  hint?: string;
  value: string;
  error?: string;
  onChange: (field: keyof GuestDetails, value: string) => void;
}) {
  const describedBy = error
    ? `${name}-error`
    : hint
      ? `${name}-hint`
      : undefined;
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required
        maxLength={type === "email" ? 254 : 80}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={inputClasses}
      />
      {error ? (
        <p id={`${name}-error`} className="mt-1.5 text-sm text-timber">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${name}-hint`} className="mt-1.5 text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
