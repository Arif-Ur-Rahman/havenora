import { addDays } from "./dates";
import type { Day, IsoDate } from "./types";

/**
 * Which dates a guest may pick, worked out from the availability the API
 * sent. The API checks every stay again when it is priced and booked; these
 * rules only keep the calendar from offering a stay it would refuse.
 *
 * Dates are "YYYY-MM-DD", so comparing them as text compares them in time.
 */
export interface StayRules {
  days: ReadonlyMap<IsoDate, Day>;
  maxNights: number;
}

function isOpen(rules: StayRules, date: IsoDate): boolean {
  return rules.days.get(date)?.available === true;
}

/** A stay may start here: the night is open and the minimum stay fits. */
export function canCheckIn(rules: StayRules, date: IsoDate): boolean {
  const day = rules.days.get(date);
  if (!day?.available || day.min_nights > rules.maxNights) return false;
  for (let night = 1; night < day.min_nights; night++) {
    if (!isOpen(rules, addDays(date, night))) return false;
  }
  return true;
}

/** The earliest check-out for a stay starting on a date: its minimum stay. */
export function earliestCheckOut(rules: StayRules, checkIn: IsoDate): IsoDate {
  return addDays(checkIn, rules.days.get(checkIn)?.min_nights ?? 1);
}

/**
 * The latest check-out for a stay starting on a date: the morning the next
 * guest arrives, or the longest stay allowed.
 */
export function latestCheckOut(rules: StayRules, checkIn: IsoDate): IsoDate {
  let nights = 0;
  while (nights < rules.maxNights && isOpen(rules, addDays(checkIn, nights))) {
    nights++;
  }
  return addDays(checkIn, nights);
}

/**
 * A stay starting on `checkIn` may end here. The check-out date's own night
 * does not need to be open: another guest can arrive that afternoon.
 */
export function canCheckOut(
  rules: StayRules,
  checkIn: IsoDate,
  date: IsoDate,
): boolean {
  return (
    date >= earliestCheckOut(rules, checkIn) &&
    date <= latestCheckOut(rules, checkIn)
  );
}

/** A complete, allowed stay. */
export function isValidStay(
  rules: StayRules,
  checkIn: IsoDate,
  checkOut: IsoDate,
): boolean {
  return canCheckIn(rules, checkIn) && canCheckOut(rules, checkIn, checkOut);
}
