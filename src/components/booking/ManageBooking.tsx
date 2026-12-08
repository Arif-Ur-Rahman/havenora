"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { buttonClasses } from "@/components/button";
import { bookHref } from "@/components/navigation";
import { ApiError, bookingApi, currentBooking } from "@/lib/booking/api";
import {
  formatDate,
  formatMoment,
  formatMoney,
  formatPropertyMoment,
  formatTime,
  plural,
} from "@/lib/booking/dates";
import type { Booking } from "@/lib/booking/types";

import { Loading, Notice } from "./Notice";
import { PriceSummary } from "./PriceSummary";

/** How long to keep checking for a payment the guest has just made. */
const paymentChecks = 30;
const paymentCheckDelay = 2000;

// The stored link only changes when a page loads, so there is nothing to
// listen for.
const subscribe = () => () => {};
// On the server, and until the browser has looked, the link is not known.
const notRead = "not-read";

/**
 * A guest's own booking, reached by the private link in their email or
 * straight after paying: its status, the details, and cancelling it.
 *
 * The link's secret is taken out of the page address as the page loads (see
 * currentBooking in lib/booking/api.ts) and read from there.
 */
export function ManageBooking() {
  const stored = useSyncExternalStore(
    subscribe,
    currentBooking.snapshot,
    () => notRead,
  );
  const link = useMemo(
    () => (stored === notRead ? null : currentBooking.parse(stored)),
    [stored],
  );
  const reference = link?.reference;
  const token = link?.token;
  const justPaid = link?.paid === true;

  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Counts the checks made while waiting for a payment to be confirmed.
  const [checks, setChecks] = useState(0);

  const waitingForPayment =
    justPaid && booking?.status === "pending" && checks < paymentChecks;

  useEffect(() => {
    if (!reference || !token) return;
    const controller = new AbortController();
    bookingApi
      .booking(reference, token, controller.signal)
      .then((result) => {
        setBooking(result);
        setError(null);
      })
      .catch((problem) => {
        if (controller.signal.aborted) return;
        setError(
          problem instanceof ApiError ? problem.message : String(problem),
        );
      });
    return () => controller.abort();
  }, [reference, token, checks]);

  // The payment provider tells the booking system about a payment a moment
  // after the guest is sent back here, so look again until it has.
  useEffect(() => {
    if (!waitingForPayment) return;
    const timer = setTimeout(
      () => setChecks((count) => count + 1),
      paymentCheckDelay,
    );
    return () => clearTimeout(timer);
  }, [waitingForPayment, checks]);

  if (stored === notRead) return <Loading label="Loading your booking…" />;
  if (!link) {
    return (
      <Notice title="Open the link in your confirmation email">
        Your booking has a private link, sent to you by email when you booked.
        If you cannot find it,{" "}
        <Link href="/contact" className="font-semibold text-timber underline">
          contact us
        </Link>{" "}
        with your booking reference.
      </Notice>
    );
  }
  if (error && !booking) {
    return (
      <Notice tone="error" title="We could not open this booking">
        {error}
      </Notice>
    );
  }
  if (!booking) return <Loading label="Loading your booking…" />;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
      <div>
        <Status
          booking={booking}
          waitingForPayment={waitingForPayment}
          stillUnpaid={justPaid && booking.status === "pending"}
          onCheckAgain={() => setChecks(0)}
        />

        {booking.status === "confirmed" && (
          <>
            <section aria-labelledby="arrival-title" className="mt-10">
              <h2
                id="arrival-title"
                className="font-serif text-2xl font-semibold tracking-tight"
              >
                Address and arrival
              </h2>
              {booking.arrival_details ? (
                <p className="mt-3 leading-relaxed whitespace-pre-line text-ink/85">
                  {booking.arrival_details}
                </p>
              ) : (
                <p className="mt-3 leading-relaxed text-muted">
                  We will send the address and arrival instructions before your
                  stay.
                </p>
              )}
            </section>
            <Cancellation
              booking={booking}
              token={token!}
              onCancelled={setBooking}
            />
          </>
        )}

        {booking.status === "pending" && !waitingForPayment && (
          <HeldDates booking={booking} token={token!} onReleased={setBooking} />
        )}
      </div>

      <aside
        aria-label="Booking details"
        className="h-fit rounded-2xl border border-line bg-white p-6"
      >
        <p className="eyebrow text-muted">Booking reference</p>
        <p className="mt-1 font-serif text-2xl font-semibold tracking-wide">
          {booking.reference}
        </p>
        <dl className="mt-5 space-y-3 border-y border-line py-5 text-sm">
          <div>
            <dt className="eyebrow text-muted">Check-in</dt>
            <dd className="mt-1">
              {formatDate(booking.check_in)}, from{" "}
              {formatTime(booking.check_in_time)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">Check-out</dt>
            <dd className="mt-1">
              {formatDate(booking.check_out)}, by{" "}
              {formatTime(booking.check_out_time)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">Guests</dt>
            <dd className="mt-1">
              {plural(booking.guests, "guest")},{" "}
              {plural(booking.nights, "night")}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">Booked by</dt>
            <dd className="mt-1 break-words">
              {booking.first_name} {booking.last_name}
              <br />
              {booking.email}
            </dd>
          </div>
        </dl>
        <div className="mt-5">
          <PriceSummary
            price={booking}
            totalLabel={booking.status === "pending" ? "Total" : "Total paid"}
          />
        </div>
      </aside>
    </div>
  );
}

function Status({
  booking,
  waitingForPayment,
  stillUnpaid,
  onCheckAgain,
}: {
  booking: Booking;
  waitingForPayment: boolean;
  stillUnpaid: boolean;
  onCheckAgain: () => void;
}) {
  const money = (cents: number) => formatMoney(cents, booking.currency);
  const heading =
    "font-serif text-3xl font-semibold tracking-tight sm:text-4xl";

  if (booking.status === "confirmed") {
    return (
      <div>
        <p className="eyebrow text-sage-dark">Confirmed</p>
        <h2 className={`mt-3 ${heading}`}>
          You are booked, {booking.first_name}
        </h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
          Your payment has been received and your stay at{" "}
          {booking.property_name} is confirmed. We have emailed the details to{" "}
          {booking.email}.
        </p>
      </div>
    );
  }
  if (booking.status === "cancelled") {
    return (
      <div>
        <p className="eyebrow text-timber">Cancelled</p>
        <h2 className={`mt-3 ${heading}`}>This booking is cancelled</h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
          {booking.refund_amount > 0
            ? booking.refund_status === "pending"
              ? `Your refund of ${money(booking.refund_amount)} is being processed. It usually arrives within 5 to 10 business days.`
              : `We have refunded ${money(booking.refund_amount)} to your original payment method. It usually arrives within 5 to 10 business days.`
            : "No payment is owed and nothing more will be charged."}
        </p>
        <Link href={bookHref} className={buttonClasses("secondary", "mt-6")}>
          Book another stay
        </Link>
      </div>
    );
  }
  if (booking.status === "expired") {
    return (
      <div>
        <p className="eyebrow text-timber">Not completed</p>
        <h2 className={`mt-3 ${heading}`}>This booking was not completed</h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
          {booking.refund_amount > 0
            ? `Your payment arrived after the hold on these dates had ended, and they were no longer available. Your payment of ${money(booking.refund_amount)} is being refunded in full.`
            : "The dates were held for a while but the payment was not finished, so they have been released. Nothing was charged."}
        </p>
        <Link href={bookHref} className={buttonClasses("primary", "mt-6")}>
          Choose your dates again
        </Link>
      </div>
    );
  }
  if (waitingForPayment) {
    return (
      <div>
        <p className="eyebrow text-timber">Almost there</p>
        <h2 className={`mt-3 ${heading}`}>Confirming your payment</h2>
        <div className="mt-5">
          <Loading label="This takes a few seconds. Please keep this page open." />
        </div>
      </div>
    );
  }
  if (stillUnpaid) {
    return (
      <div>
        <p className="eyebrow text-timber">Waiting for payment</p>
        <h2 className={`mt-3 ${heading}`}>
          We have not received your payment yet
        </h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
          If you paid, it can take a minute to reach us. You will get an email
          as soon as the booking is confirmed.
        </p>
        <button
          type="button"
          onClick={onCheckAgain}
          className={buttonClasses("secondary", "mt-6")}
        >
          Check again
        </button>
      </div>
    );
  }
  return (
    <div>
      <p className="eyebrow text-timber">Waiting for payment</p>
      <h2 className={`mt-3 ${heading}`}>Your dates are on hold</h2>
    </div>
  );
}

/** An unpaid booking: pay for it, or let the dates go. */
function HeldDates({
  booking,
  token,
  onReleased,
}: {
  booking: Booking;
  token: string;
  onReleased: (booking: Booking) => void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function release() {
    setWorking(true);
    setError(null);
    try {
      onReleased(await bookingApi.cancelBooking(booking.reference, token));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : String(problem));
    }
    setWorking(false);
  }

  return (
    <div className="mt-4">
      <p className="max-w-xl text-lg leading-relaxed text-muted">
        We are holding these dates for you
        {booking.hold_expires_at &&
          ` until ${formatMoment(booking.hold_expires_at, { hour: "numeric", minute: "2-digit" })}`}
        . Pay to confirm the booking, or release the dates if you have changed
        your mind.
      </p>
      {error && (
        <Notice tone="error" className="mt-5">
          {error}
        </Notice>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        {booking.payment_url && (
          <a href={booking.payment_url} className={buttonClasses("primary")}>
            Continue to payment
          </a>
        )}
        <button
          type="button"
          onClick={release}
          disabled={working}
          className={buttonClasses("secondary", "disabled:opacity-60")}
        >
          {working ? "Releasing…" : "Release these dates"}
        </button>
      </div>
    </div>
  );
}

function Cancellation({
  booking,
  token,
  onCancelled,
}: {
  booking: Booking;
  token: string;
  onCancelled: (booking: Booking) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { cancellation, currency } = booking;
  const refund = cancellation.refund_if_cancelled_now;

  async function cancel() {
    setWorking(true);
    setError(null);
    try {
      onCancelled(
        await bookingApi.cancelBooking(booking.reference, token, reason),
      );
      window.scrollTo({ top: 0 });
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : String(problem));
      setWorking(false);
    }
  }

  return (
    <section aria-labelledby="cancel-title" className="mt-10">
      <h2
        id="cancel-title"
        className="font-serif text-2xl font-semibold tracking-tight"
      >
        Cancellation
      </h2>
      <p className="mt-3 leading-relaxed text-muted">
        {cancellation.policy}
        {cancellation.free_until &&
          new Date(cancellation.free_until) > new Date() &&
          ` Free cancellation ends ${formatPropertyMoment(cancellation.free_until, booking.timezone)}.`}
      </p>

      {!cancellation.can_cancel ? (
        <p className="mt-3 leading-relaxed text-muted">
          This stay has started, so it can no longer be cancelled online. Please{" "}
          <Link href="/contact" className="font-semibold text-timber underline">
            contact us
          </Link>{" "}
          if you need help.
        </p>
      ) : !confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={buttonClasses("secondary", "mt-5")}
        >
          Cancel this booking
        </button>
      ) : (
        <div className="mt-5 rounded-2xl border border-timber/40 bg-timber/5 p-5">
          <p className="font-semibold">Cancel your stay?</p>
          <p className="mt-1 text-sm leading-relaxed">
            {refund > 0
              ? `If you cancel now, ${formatMoney(refund, currency)} of the ${formatMoney(booking.total, currency)} you paid will be refunded.`
              : "If you cancel now, no refund is due under the terms of this booking."}{" "}
            This cannot be undone.
          </p>
          <label
            htmlFor="cancel-reason"
            className="mt-4 block text-sm font-medium"
          >
            Reason <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="cancel-reason"
            type="text"
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1.5 block w-full rounded-xl border border-ink/20 bg-white px-3.5 py-2.5 text-base"
          />
          {error && (
            <Notice tone="error" className="mt-4">
              {error}
            </Notice>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={cancel}
              disabled={working}
              className={buttonClasses("primary", "disabled:opacity-60")}
            >
              {working ? "Cancelling…" : "Yes, cancel the booking"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={working}
              className={buttonClasses("secondary")}
            >
              Keep my booking
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
