"use client";

import { useEffect, useState } from "react";

import { Loading, Notice } from "@/components/booking/Notice";
import {
  adminApi,
  messageOf,
  type SettingsChanges,
} from "@/lib/booking/admin-api";
import {
  addDays,
  formatDate,
  formatMoney,
  formatShortDate,
  isIsoDate,
} from "@/lib/booking/dates";
import type { PropertySettings, RateRule } from "@/lib/booking/types";

import { Button, Field, inputClasses, Panel, toCents, toDollars } from "./ui";

/** The settings form as text, the way the owner types it. */
function toForm(settings: PropertySettings) {
  return {
    is_bookable: settings.is_bookable,
    base_nightly_rate: toDollars(settings.base_nightly_rate),
    weekend_nightly_rate: toDollars(settings.weekend_nightly_rate),
    cleaning_fee: toDollars(settings.cleaning_fee),
    min_nights: String(settings.min_nights),
    max_nights: String(settings.max_nights),
    min_advance_days: String(settings.min_advance_days),
    max_advance_days: String(settings.max_advance_days),
    max_guests: String(settings.max_guests),
    check_in_time: settings.check_in_time.slice(0, 5),
    check_out_time: settings.check_out_time.slice(0, 5),
    weekly_discount_percent: String(settings.weekly_discount_percent),
    monthly_discount_percent: String(settings.monthly_discount_percent),
    free_cancellation_days: String(settings.free_cancellation_days),
    late_cancellation_refund_percent: String(
      settings.late_cancellation_refund_percent,
    ),
    arrival_details: settings.arrival_details ?? "",
  };
}

type Form = ReturnType<typeof toForm>;

/** The form as the API wants it, or the first thing wrong with it. */
function toChanges(form: Form): SettingsChanges | string {
  const base = toCents(form.base_nightly_rate);
  const weekend =
    form.weekend_nightly_rate.trim() === ""
      ? null
      : toCents(form.weekend_nightly_rate);
  const cleaning = toCents(form.cleaning_fee || "0");
  if (base === null) return "Enter the nightly rate in dollars, such as 280.";
  if (form.weekend_nightly_rate.trim() !== "" && weekend === null) {
    return "Enter the weekend rate in dollars, or leave it empty.";
  }
  if (cleaning === null) return "Enter the cleaning fee in dollars.";

  const whole = (value: string) =>
    /^\d+$/.test(value.trim()) ? Number(value) : null;
  const numbers = {
    min_nights: whole(form.min_nights),
    max_nights: whole(form.max_nights),
    min_advance_days: whole(form.min_advance_days),
    max_advance_days: whole(form.max_advance_days),
    max_guests: whole(form.max_guests),
    weekly_discount_percent: whole(form.weekly_discount_percent),
    monthly_discount_percent: whole(form.monthly_discount_percent),
    free_cancellation_days: whole(form.free_cancellation_days),
    late_cancellation_refund_percent: whole(
      form.late_cancellation_refund_percent,
    ),
  };
  if (Object.values(numbers).some((value) => value === null)) {
    return "Nights, days, guests and percentages must be whole numbers.";
  }

  return {
    is_bookable: form.is_bookable,
    base_nightly_rate: base,
    weekend_nightly_rate: weekend,
    cleaning_fee: cleaning,
    ...(numbers as Record<keyof typeof numbers, number>),
    check_in_time: form.check_in_time,
    check_out_time: form.check_out_time,
    arrival_details: form.arrival_details.trim() || null,
  };
}

/** Prices, stay rules, cancellation terms and what guests are told on arrival. */
export function PricesPanel() {
  const [settings, setSettings] = useState<PropertySettings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let current = true;
    adminApi
      .settings()
      .then((result) => {
        if (!current) return;
        setSettings(result);
        setForm(toForm(result));
      })
      .catch((problem) => current && setError(messageOf(problem)));
    return () => {
      current = false;
    };
  }, []);

  if (!form || !settings) {
    return error ? (
      <Notice tone="error">{error}</Notice>
    ) : (
      <Loading label="Loading settings…" />
    );
  }

  const text = (field: keyof Form) => ({
    value: form[field] as string,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm({ ...form, [field]: event.target.value });
      setSaved(false);
    },
  });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    const changes = toChanges(form);
    if (typeof changes === "string") {
      setError(changes);
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const result = await adminApi.updateSettings(changes);
      setSettings(result);
      setForm(toForm(result));
      setSaved(true);
    } catch (problem) {
      setError(messageOf(problem));
    }
    setWorking(false);
  }

  const groupTitle = "font-semibold";
  const group = "grid gap-4 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className="space-y-8">
      <Panel
        title="Prices and rules"
        intro="What guests pay and which stays they can book on this site. Changes apply to new bookings; bookings already made keep the price and cancellation terms they were made with."
      >
        <form onSubmit={save} className="space-y-8">
          <label className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4">
            <input
              type="checkbox"
              checked={form.is_bookable}
              onChange={(event) => {
                setForm({ ...form, is_bookable: event.target.checked });
                setSaved(false);
              }}
              className="mt-1 size-4 accent-timber"
            />
            <span>
              <span className="font-semibold">Open for online booking</span>
              <span className="block text-sm text-muted">
                When this is off, the calendar on the Book page is replaced by a
                note to use the booking platforms.
              </span>
            </span>
          </label>

          <fieldset>
            <legend className={groupTitle}>Prices ({settings.currency})</legend>
            <div className={`mt-3 ${group}`}>
              <Field
                label="Nightly rate"
                inputMode="decimal"
                required
                {...text("base_nightly_rate")}
              />
              <Field
                label="Friday and Saturday nights"
                inputMode="decimal"
                hint="Leave empty to use the nightly rate."
                {...text("weekend_nightly_rate")}
              />
              <Field
                label="Cleaning fee"
                inputMode="decimal"
                hint="Added once to every booking."
                {...text("cleaning_fee")}
              />
            </div>
            <div className={`mt-4 ${group}`}>
              <Field
                label="Discount for 7+ nights (%)"
                inputMode="numeric"
                {...text("weekly_discount_percent")}
              />
              <Field
                label="Discount for 28+ nights (%)"
                inputMode="numeric"
                hint="Discounts come off the nights, not the cleaning fee."
                {...text("monthly_discount_percent")}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className={groupTitle}>Stays</legend>
            <div className={`mt-3 ${group}`}>
              <Field
                label="Shortest stay (nights)"
                inputMode="numeric"
                {...text("min_nights")}
              />
              <Field
                label="Longest stay (nights)"
                inputMode="numeric"
                {...text("max_nights")}
              />
              <Field
                label="Earliest check-in (days from today)"
                inputMode="numeric"
                hint="1 means tomorrow at the earliest."
                {...text("min_advance_days")}
              />
              <Field
                label="Calendar open (days ahead)"
                inputMode="numeric"
                {...text("max_advance_days")}
              />
              <Field
                label="Most guests"
                inputMode="numeric"
                {...text("max_guests")}
              />
              <Field
                label="Check-in from"
                type="time"
                required
                {...text("check_in_time")}
              />
              <Field
                label="Check-out by"
                type="time"
                required
                {...text("check_out_time")}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className={groupTitle}>Cancellation</legend>
            <div className={`mt-3 ${group}`}>
              <Field
                label="Full refund until (days before check-in)"
                inputMode="numeric"
                hint="0 means there is no free-cancellation period."
                {...text("free_cancellation_days")}
              />
              <Field
                label="Refund after that (%)"
                inputMode="numeric"
                hint="Share of the total refunded up to check-in."
                {...text("late_cancellation_refund_percent")}
              />
            </div>
            <p className="mt-3 text-sm text-muted">
              Guests are told now: “{settings.cancellation_policy}”
            </p>
          </fieldset>

          <fieldset>
            <legend className={groupTitle}>Address and arrival</legend>
            <label className="mt-3 block text-sm font-medium">
              Shown only to guests with a confirmed booking, in their
              confirmation email and on their booking page
              <textarea
                rows={5}
                maxLength={5000}
                value={form.arrival_details}
                onChange={(event) => {
                  setForm({ ...form, arrival_details: event.target.value });
                  setSaved(false);
                }}
                className={inputClasses}
              />
              <span className="mt-1 block text-xs font-normal text-muted">
                The street address, parking and how to get in. Leave out door
                codes you would rather send on the day.
              </span>
            </label>
          </fieldset>

          {error && <Notice tone="error">{error}</Notice>}
          {saved && <Notice tone="success">Saved.</Notice>}
          <Button type="submit" variant="primary" disabled={working}>
            {working ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </Panel>

      <SpecialPrices currency={settings.currency} />
    </div>
  );
}

function SpecialPrices({ currency }: { currency: string }) {
  const [rules, setRules] = useState<RateRule[] | null>(null);
  const [label, setLabel] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [rate, setRate] = useState("");
  const [minNights, setMinNights] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    adminApi
      .rateRules()
      .then((result) => current && setRules(result))
      .catch((problem) => current && setError(messageOf(problem)));
    return () => {
      current = false;
    };
  }, [version]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const cents = toCents(rate);
    const nights = minNights.trim() === "" ? null : Number(minNights);
    if (!isIsoDate(first) || !isIsoDate(last) || last < first) {
      setError("Choose the first and last night for this price.");
      return;
    }
    if (!cents) {
      setError("Enter the nightly rate in dollars, such as 350.");
      return;
    }
    if (nights !== null && (!Number.isInteger(nights) || nights < 1)) {
      setError("The shortest stay must be a whole number of nights.");
      return;
    }
    setWorking(true);
    setError(null);
    try {
      await adminApi.createRateRule({
        label,
        start_date: first,
        end_date: addDays(last, 1),
        nightly_rate: cents,
        min_nights: nights,
      });
      setLabel("");
      setFirst("");
      setLast("");
      setRate("");
      setMinNights("");
      setVersion((value) => value + 1);
    } catch (problem) {
      setError(messageOf(problem));
    }
    setWorking(false);
  }

  async function remove(id: number) {
    setError(null);
    try {
      await adminApi.deleteRateRule(id);
      setVersion((value) => value + 1);
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  return (
    <Panel
      title="Prices for particular dates"
      intro="A different nightly rate for school holidays, long weekends or events. It replaces the usual rate, weekends included. If two overlap, the shorter one applies."
    >
      <form
        onSubmit={add}
        className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
      >
        <Field
          label="Name"
          required
          maxLength={120}
          placeholder="Easter weekend"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Field
          label="First night"
          type="date"
          required
          value={first}
          onChange={(event) => setFirst(event.target.value)}
        />
        <Field
          label="Last night"
          type="date"
          required
          min={first}
          value={last}
          onChange={(event) => setLast(event.target.value)}
        />
        <Field
          label={`Nightly rate (${currency})`}
          inputMode="decimal"
          required
          value={rate}
          onChange={(event) => setRate(event.target.value)}
        />
        <Field
          label="Shortest stay"
          inputMode="numeric"
          placeholder="Usual"
          value={minNights}
          onChange={(event) => setMinNights(event.target.value)}
        />
        <Button type="submit" variant="primary" disabled={working}>
          Add
        </Button>
      </form>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {rules && rules.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line text-sm">
          {rules.map((rule) => (
            <li
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span>
                <span className="font-semibold">{rule.label}</span>
                <span className="text-muted">
                  {" "}
                  · {formatShortDate(rule.start_date)} to{" "}
                  {formatDate(addDays(rule.end_date, -1))} ·{" "}
                </span>
                {formatMoney(rule.nightly_rate, currency)} a night
                {rule.min_nights && (
                  <span className="text-muted">
                    {" "}
                    · at least {rule.min_nights} nights
                  </span>
                )}
              </span>
              <Button onClick={() => remove(rule.id)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {rules?.length === 0 && (
        <p className="mt-6 text-sm text-muted">
          No special prices yet: every night uses the usual rates.
        </p>
      )}
    </Panel>
  );
}
