"use client";

import { useEffect, useState } from "react";

import { Loading, Notice } from "@/components/booking/Notice";
import { adminApi, messageOf } from "@/lib/booking/admin-api";
import {
  addDays,
  addMonths,
  formatDate,
  formatFullDate,
  formatMoney,
  formatMonth,
  formatShortDate,
  isIsoDate,
  monthOf,
  monthWeeks,
  weekdayLabels,
} from "@/lib/booking/dates";
import type { AdminCalendar, IsoDate } from "@/lib/booking/types";

import { Button, Field, Panel } from "./ui";

const monthsShown = 3;

type Kind = "direct" | "platform" | "closed" | "clash" | "free" | "past";

const kinds: Record<Kind, { label: string; cell: string }> = {
  direct: { label: "Booked on this site", cell: "bg-timber text-white" },
  platform: { label: "Booked on a platform", cell: "bg-sage-dark text-white" },
  closed: { label: "Closed by you", cell: "bg-ink/70 text-white" },
  clash: {
    label: "Booked twice",
    cell: "bg-white text-timber-dark ring-2 ring-timber ring-inset font-bold",
  },
  free: { label: "Free", cell: "bg-white" },
  past: { label: "Past or not open", cell: "bg-sand/60 text-muted/70" },
};

/** What occupies each night, from the ranges the API sent. */
function nightsOf(calendar: AdminCalendar) {
  const nights = new Map<IsoDate, { kind: Kind; what: string }>();
  const fill = (start: IsoDate, end: IsoDate, kind: Kind, what: string) => {
    for (let date = start; date < end; date = addDays(date, 1)) {
      const existing = nights.get(date);
      // A night on this site and on a platform at once is a double booking.
      const clash =
        existing &&
        [existing.kind, kind].includes("direct") &&
        [existing.kind, kind].includes("platform");
      nights.set(
        date,
        clash
          ? { kind: "clash", what: `${existing.what} and ${what}` }
          : (existing ?? { kind, what }),
      );
    }
  };
  for (const booking of calendar.bookings) {
    fill(
      booking.check_in,
      booking.check_out,
      "direct",
      `${booking.reference}, ${booking.guest_name}${booking.status === "pending" ? " (not paid yet)" : ""}`,
    );
  }
  for (const event of calendar.external) {
    fill(event.start_date, event.end_date, "platform", event.feed_name);
  }
  for (const block of calendar.blocks) {
    fill(block.start_date, block.end_date, "closed", block.reason ?? "Closed");
  }
  return nights;
}

/** The whole calendar at a glance, and closing dates to guests. */
export function CalendarPanel() {
  const [month, setMonth] = useState<IsoDate | null>(null);
  const [calendar, setCalendar] = useState<AdminCalendar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    // Until the API says what "today" is at the property, start from the
    // browser's month; it is corrected by the first answer.
    const start = month ?? monthOf(new Date().toISOString().slice(0, 10));
    adminApi
      .calendar(start, addMonths(start, monthsShown))
      .then((result) => {
        if (!current) return;
        setCalendar(result);
        setError(null);
      })
      .catch((problem) => current && setError(messageOf(problem)));
    return () => {
      current = false;
    };
  }, [month, version]);

  const reload = () => setVersion((value) => value + 1);

  return (
    <div className="space-y-8">
      <Panel
        title="Calendar"
        intro="Every night, whoever booked it. Prices are shown on free nights that guests can book."
      >
        {error && <Notice tone="error">{error}</Notice>}
        {!calendar && !error && <Loading label="Loading the calendar…" />}
        {calendar && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                {(Object.keys(kinds) as Kind[]).map((kind) => (
                  <li key={kind} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-4 rounded border border-line ${kinds[kind].cell}`}
                    />
                    {kinds[kind].label}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Button onClick={() => setMonth(addMonths(calendar.start, -1))}>
                  Earlier
                </Button>
                <Button onClick={() => setMonth(monthOf(calendar.today))}>
                  Today
                </Button>
                <Button onClick={() => setMonth(addMonths(calendar.start, 1))}>
                  Later
                </Button>
              </div>
            </div>
            <Months calendar={calendar} />
          </>
        )}
      </Panel>

      {calendar && <ClosedDates calendar={calendar} onChange={reload} />}
    </div>
  );
}

function Months({ calendar }: { calendar: AdminCalendar }) {
  const nights = nightsOf(calendar);
  const days = new Map(calendar.days.map((day) => [day.date, day]));
  const months = Array.from({ length: monthsShown }, (_, index) =>
    addMonths(calendar.start, index),
  );

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-3">
      {months.map((month) => (
        <table
          key={month}
          className="w-full table-fixed border-separate border-spacing-0.5"
        >
          <caption className="pb-3 text-left font-serif text-lg font-semibold">
            {formatMonth(month)}
          </caption>
          <thead>
            <tr>
              {weekdayLabels.map((weekday) => (
                <th
                  key={weekday.long}
                  scope="col"
                  abbr={weekday.long}
                  className="pb-1 text-xs font-medium text-muted"
                >
                  {weekday.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(month).map((week, row) => (
              <tr key={row}>
                {week.map((date, column) => {
                  if (!date) return <td key={column} />;
                  const night = nights.get(date);
                  const day = days.get(date);
                  const kind: Kind =
                    night?.kind ?? (day?.available ? "free" : "past");
                  const detail =
                    night?.what ??
                    (day?.available
                      ? `Free, ${formatMoney(day.rate)} a night`
                      : "Not open for booking");
                  return (
                    <td
                      key={date}
                      title={`${formatFullDate(date)}: ${detail}`}
                      className={`h-12 rounded-md border border-line text-center align-middle text-sm tabular-nums ${kinds[kind].cell} ${date === calendar.today ? "outline-2 outline-offset-1 outline-ink" : ""}`}
                    >
                      {Number(date.slice(8))}
                      <span className="sr-only">: {detail}</span>
                      {kind === "free" && day && (
                        <span
                          aria-hidden="true"
                          className="block text-[0.65rem] leading-tight text-muted"
                        >
                          {formatMoney(day.rate)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function ClosedDates({
  calendar,
  onChange,
}: {
  calendar: AdminCalendar;
  onChange: () => void;
}) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function close(event: React.FormEvent) {
    event.preventDefault();
    if (!isIsoDate(first) || !isIsoDate(last) || last < first) {
      setError("Choose the first and last night to close.");
      return;
    }
    setWorking(true);
    setError(null);
    try {
      // The API takes the day after the last night, like a check-out date.
      await adminApi.createBlock({
        start_date: first,
        end_date: addDays(last, 1),
        reason,
      });
      setFirst("");
      setLast("");
      setReason("");
      onChange();
    } catch (problem) {
      setError(messageOf(problem));
    }
    setWorking(false);
  }

  async function reopen(id: number) {
    setError(null);
    try {
      await adminApi.deleteBlock(id);
      onChange();
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  return (
    <Panel
      title="Close dates"
      intro="Close nights you do not want guests to book on this site, such as when you are using the home yourself. Closed dates are also sent to any platform that imports your calendar."
    >
      <form
        onSubmit={close}
        className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_2fr_auto]"
      >
        <Field
          label="First night"
          type="date"
          required
          min={calendar.today}
          value={first}
          onChange={(event) => setFirst(event.target.value)}
        />
        <Field
          label="Last night"
          type="date"
          required
          min={first || calendar.today}
          value={last}
          onChange={(event) => setLast(event.target.value)}
        />
        <Field
          label="Note (optional, only you see it)"
          maxLength={255}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <Button type="submit" variant="primary" disabled={working}>
          Close these nights
        </Button>
      </form>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {calendar.blocks.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line text-sm">
          {calendar.blocks.map((block) => (
            <li
              key={block.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span>
                {formatShortDate(block.start_date)} to{" "}
                {formatDate(addDays(block.end_date, -1))}
                {block.reason && (
                  <span className="text-muted"> · {block.reason}</span>
                )}
              </span>
              <Button onClick={() => reopen(block.id)}>Open again</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">
        The list shows closed dates in the months on screen.
      </p>
    </Panel>
  );
}
