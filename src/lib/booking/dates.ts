import type { IsoDate } from "./types";

/**
 * Calendar dates as "YYYY-MM-DD" strings. All arithmetic is done in UTC, so
 * a date never shifts by a day in the visitor's own time zone.
 */

function parse(date: IsoDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function iso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: string | null | undefined): value is IsoDate {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parse(value);
  return !Number.isNaN(date.getTime()) && iso(date) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const result = parse(date);
  result.setUTCDate(result.getUTCDate() + days);
  return iso(result);
}

/** Whole days from `from` to `to`: the number of nights of a stay. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}

/** The first day of a date's month. */
export function monthOf(date: IsoDate): IsoDate {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(month: IsoDate, months: number): IsoDate {
  const result = parse(monthOf(month));
  result.setUTCMonth(result.getUTCMonth() + months);
  return iso(result);
}

/** The same day in another month, or that month's last day if it is shorter. */
export function shiftMonth(date: IsoDate, months: number): IsoDate {
  const month = addMonths(date, months);
  const lastDay = Number(addDays(addMonths(month, 1), -1).slice(8));
  const day = Math.min(Number(date.slice(8)), lastDay);
  return `${month.slice(0, 8)}${String(day).padStart(2, "0")}`;
}

/** Day of the week, counting from Monday as 0. */
export function weekdayIndex(date: IsoDate): number {
  return (parse(date).getUTCDay() + 6) % 7;
}

/**
 * The weeks of a month for a calendar that starts on Monday. Days outside
 * the month are null.
 */
export function monthWeeks(month: IsoDate): (IsoDate | null)[][] {
  const first = parse(monthOf(month));
  const leading = weekdayIndex(iso(first));
  const cells: (IsoDate | null)[] = Array.from({ length: leading }, () => null);
  for (
    const day = new Date(first);
    day.getUTCMonth() === first.getUTCMonth();
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    cells.push(iso(day));
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (IsoDate | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

export const weekdayLabels = [
  { short: "Mo", long: "Monday" },
  { short: "Tu", long: "Tuesday" },
  { short: "We", long: "Wednesday" },
  { short: "Th", long: "Thursday" },
  { short: "Fr", long: "Friday" },
  { short: "Sa", long: "Saturday" },
  { short: "Su", long: "Sunday" },
];

function formatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("en-AU", {
    ...options,
    timeZone: "UTC",
  });
  return (date: IsoDate) => format.format(parse(date));
}

/** "January 2027" */
export const formatMonth = formatter({ month: "long", year: "numeric" });
/** "Wed 13 Jan 2027" */
export const formatDate = formatter({
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
/** "13 Jan" */
export const formatShortDate = formatter({ day: "numeric", month: "short" });
/** "Wednesday 13 January 2027", for screen readers */
export const formatFullDate = formatter({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "15:00:00" becomes "3 pm"; "10:30:00" becomes "10:30 am". */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const hour = hours % 12 || 12;
  const suffix = hours < 12 ? "am" : "pm";
  return minutes
    ? `${hour}:${String(minutes).padStart(2, "0")} ${suffix}`
    : `${hour} ${suffix}`;
}

/** A moment, such as when a hold ends, in the visitor's own time zone. */
export function formatMoment(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  },
): string {
  return new Intl.DateTimeFormat("en-AU", options).format(new Date(value));
}

/**
 * A deadline at the property, in the property's own time zone and saying
 * so: "Wed 6 Jan, 3:00 pm (Melbourne time)". A guest abroad would otherwise
 * read it in their own time and could miss it.
 */
export function formatPropertyMoment(value: string, timeZone?: string): string {
  if (!timeZone) return formatMoment(value);
  const city = timeZone.split("/").pop()?.replaceAll("_", " ") ?? timeZone;
  return `${formatMoment(value, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  })} (${city} time)`;
}

/** "$1,250" or "$1,250.50". */
export function formatMoney(cents: number, currency = "AUD"): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
