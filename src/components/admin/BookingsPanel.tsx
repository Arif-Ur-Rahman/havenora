"use client";

import { useEffect, useState } from "react";

import { Loading, Notice } from "@/components/booking/Notice";
import { PriceSummary } from "@/components/booking/PriceSummary";
import {
  adminApi,
  type BookingFilter,
  messageOf,
} from "@/lib/booking/admin-api";
import {
  formatDate,
  formatMoment,
  formatMoney,
  formatShortDate,
  plural,
} from "@/lib/booking/dates";
import type { AdminBooking } from "@/lib/booking/types";

import { Badge, Button, Field, Panel, toCents, toDollars } from "./ui";

const filters: { id: BookingFilter; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past stays" },
  { id: "cancelled", label: "Cancelled" },
  { id: "unpaid", label: "Unpaid" },
  { id: "all", label: "All" },
];

function StatusBadge({ booking }: { booking: AdminBooking }) {
  if (booking.payment?.status === "refund_pending") {
    return <Badge tone="red">Refund not sent</Badge>;
  }
  const badges = {
    confirmed: <Badge tone="green">Confirmed</Badge>,
    pending: <Badge tone="amber">Waiting for payment</Badge>,
    cancelled: <Badge tone="grey">Cancelled</Badge>,
    expired: <Badge tone="grey">Not paid</Badge>,
  };
  return badges[booking.status];
}

/** Direct bookings: find one, see its details, cancel and refund it. */
export function BookingsPanel() {
  const [filter, setFilter] = useState<BookingFilter>("upcoming");
  const [search, setSearch] = useState("");
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    // A short pause, so typing a search does not ask on every letter.
    const timer = setTimeout(() => {
      adminApi
        .bookings(filter, search)
        .then((result) => {
          if (!current) return;
          setBookings(result);
          setError(null);
        })
        .catch((problem) => current && setError(messageOf(problem)));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filter, search]);

  function replace(updated: AdminBooking) {
    setBookings(
      (list) => list?.map((b) => (b.id === updated.id ? updated : b)) ?? null,
    );
  }

  return (
    <Panel
      title="Bookings"
      intro="Bookings made on this website. Bookings made on Airbnb and the other platforms are managed there, and appear on the Calendar tab once their calendars are linked."
    >
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className="rounded-full border border-line px-3.5 py-1.5 text-sm font-medium transition-colors hover:bg-sand aria-pressed:border-ink aria-pressed:bg-sand"
            >
              {item.label}
            </button>
          ))}
        </div>
        <Field
          label="Search"
          type="search"
          placeholder="Reference, name or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="ml-auto w-full sm:w-64"
        />
      </div>

      <div className="mt-6">
        {error && <Notice tone="error">{error}</Notice>}
        {!bookings && !error && <Loading label="Loading bookings…" />}
        {bookings?.length === 0 && (
          <p className="text-muted">No bookings to show here.</p>
        )}
        <ul className="divide-y divide-line border-y border-line empty:hidden">
          {bookings?.map((booking) => (
            <li key={booking.id}>
              <button
                type="button"
                aria-expanded={openId === booking.id}
                onClick={() =>
                  setOpenId(openId === booking.id ? null : booking.id)
                }
                className="grid w-full grid-cols-2 items-center gap-x-4 gap-y-1 py-4 text-left text-sm hover:bg-canvas sm:grid-cols-[9rem_1fr_1fr_6rem_auto]"
              >
                <span className="font-semibold tracking-wide">
                  {booking.reference}
                </span>
                <span>
                  {formatShortDate(booking.check_in)} to{" "}
                  {formatDate(booking.check_out)}
                </span>
                <span>
                  {booking.first_name} {booking.last_name}
                  <span className="text-muted">
                    {" "}
                    · {plural(booking.guests, "guest")}
                  </span>
                </span>
                <span className="tabular-nums">
                  {formatMoney(booking.total, booking.currency)}
                </span>
                <span className="flex flex-wrap gap-1.5 sm:justify-end">
                  {booking.has_conflict && (
                    <Badge tone="red">Check calendar</Badge>
                  )}
                  <StatusBadge booking={booking} />
                </span>
              </button>
              {openId === booking.id && (
                <BookingDetail booking={booking} onChange={replace} />
              )}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

function BookingDetail({
  booking,
  onChange,
}: {
  booking: AdminBooking;
  onChange: (booking: AdminBooking) => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const money = (cents: number) => formatMoney(cents, booking.currency);
  const { payment } = booking;

  async function run(action: () => Promise<AdminBooking | void>, done: string) {
    setWorking(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await action();
      if (updated) onChange(updated);
      setMessage(done);
    } catch (problem) {
      setError(messageOf(problem));
    }
    setWorking(false);
  }

  return (
    <div className="grid gap-8 bg-canvas px-4 py-6 sm:px-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-5 text-sm">
        {booking.has_conflict && (
          <Notice
            tone="error"
            title="A platform calendar shows these dates as taken"
          >
            Look at the Calendar tab. If the platform imports your
            direct-booking calendar this may be this same booking shown back to
            you. Otherwise two guests have the same dates.
          </Notice>
        )}
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Detail term="Guest">
            {booking.first_name} {booking.last_name}
            <br />
            <a
              className="text-timber underline"
              href={`mailto:${booking.email}`}
            >
              {booking.email}
            </a>
            <br />
            <a
              className="text-timber underline"
              href={`tel:${booking.phone.replace(/[^\d+]/g, "")}`}
            >
              {booking.phone}
            </a>
          </Detail>
          <Detail term="Stay">
            {formatDate(booking.check_in)} to {formatDate(booking.check_out)}
            <br />
            {plural(booking.nights, "night")}, {plural(booking.guests, "guest")}
          </Detail>
          <Detail term="Booked">
            {formatMoment(booking.created_at)}
            {booking.status === "pending" && booking.hold_expires_at && (
              <>
                <br />
                Dates held until{" "}
                {formatMoment(booking.hold_expires_at, {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </>
            )}
          </Detail>
          <Detail term="Payment">
            {payment ? (
              <>
                {
                  {
                    created: "Not paid yet",
                    expired: "Payment page closed, nothing paid",
                    paid: `Paid ${money(payment.amount)}`,
                    refund_pending: `Paid ${money(payment.amount)}. Refund of ${money(payment.refund_due)} not sent yet`,
                    refunded: `Paid ${money(payment.amount)}, refunded ${money(payment.refunded_amount)}`,
                  }[payment.status]
                }
                <br />
                <span className="text-muted">
                  {payment.provider === "mock"
                    ? "Test payment"
                    : payment.provider}
                  {payment.payment_id && ` · ${payment.payment_id}`}
                </span>
              </>
            ) : (
              "No payment started"
            )}
          </Detail>
          {booking.message && (
            <Detail term="Message from the guest" wide>
              <span className="whitespace-pre-line">{booking.message}</span>
            </Detail>
          )}
          {booking.status === "cancelled" && (
            <Detail term="Cancelled" wide>
              {booking.cancelled_at && formatMoment(booking.cancelled_at)} by
              the {booking.cancelled_by === "admin" ? "owner" : "guest"}
              {booking.cancellation_reason &&
                `: ${booking.cancellation_reason}`}
            </Detail>
          )}
          <Detail term="Cancellation terms" wide>
            {booking.cancellation_policy}
          </Detail>
        </dl>

        {message && <Notice tone="success">{message}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex flex-wrap gap-2">
          {payment?.status === "refund_pending" && (
            <Button
              variant="primary"
              disabled={working}
              onClick={() =>
                run(
                  () => adminApi.retryRefund(booking.id),
                  "The refund has been sent.",
                )
              }
            >
              Retry refund of {money(payment.refund_due)}
            </Button>
          )}
          {booking.status === "confirmed" && (
            <>
              <Button
                disabled={working}
                onClick={() =>
                  run(
                    () => adminApi.resendConfirmation(booking.id),
                    `Confirmation sent again to ${booking.email}.`,
                  )
                }
              >
                Send confirmation again
              </Button>
              {!cancelling && (
                <Button variant="danger" onClick={() => setCancelling(true)}>
                  Cancel booking
                </Button>
              )}
            </>
          )}
        </div>

        {cancelling && booking.status === "confirmed" && (
          <CancelForm
            booking={booking}
            onClose={() => setCancelling(false)}
            onCancelled={(updated) => {
              onChange(updated);
              setCancelling(false);
              setMessage(
                "The booking is cancelled and its dates are open again.",
              );
            }}
          />
        )}
      </div>

      <div className="h-fit rounded-xl border border-line bg-white p-4">
        <PriceSummary price={booking} />
      </div>
    </div>
  );
}

function Detail({
  term,
  wide = false,
  children,
}: {
  term: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="eyebrow text-muted">{term}</dt>
      <dd className="mt-1 leading-relaxed break-words">{children}</dd>
    </div>
  );
}

function CancelForm({
  booking,
  onClose,
  onCancelled,
}: {
  booking: AdminBooking;
  onClose: () => void;
  onCancelled: (booking: AdminBooking) => void;
}) {
  const [refund, setRefund] = useState(toDollars(booking.policy_refund));
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const money = (cents: number) => formatMoney(cents, booking.currency);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const cents = toCents(refund);
    if (cents === null || cents > booking.refundable) {
      setError(`Enter a refund between 0 and ${money(booking.refundable)}.`);
      return;
    }
    setWorking(true);
    setError(null);
    try {
      onCancelled(
        await adminApi.cancelBooking(booking.id, {
          refund_amount: cents,
          reason,
          notify_guest: notify,
        }),
      );
    } catch (problem) {
      setError(messageOf(problem));
      setWorking(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border border-timber/40 bg-white p-5"
    >
      <p className="font-semibold">Cancel booking {booking.reference}?</p>
      <p className="mt-1 text-muted">
        The dates open for booking again straight away. This cannot be undone.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field
          label={`Refund (${booking.currency})`}
          inputMode="decimal"
          value={refund}
          onChange={(event) => setRefund(event.target.value)}
          hint={`The guest paid ${money(booking.refundable)}. Their terms give ${money(booking.policy_refund)} today.`}
        />
        <Field
          label="Reason (optional)"
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          hint="Kept with the booking for your records."
        />
      </div>
      <label className="mt-4 flex items-center gap-2.5">
        <input
          type="checkbox"
          checked={notify}
          onChange={(event) => setNotify(event.target.checked)}
          className="size-4 accent-timber"
        />
        Email the guest that the booking is cancelled
      </label>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={working}>
          {working ? "Cancelling…" : "Cancel the booking"}
        </Button>
        <Button onClick={onClose} disabled={working}>
          Keep the booking
        </Button>
      </div>
    </form>
  );
}
