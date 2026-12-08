"use client";

import { useEffect, useRef, useState } from "react";

import {
  addDays,
  addMonths,
  formatFullDate,
  formatMonth,
  monthOf,
  monthWeeks,
  shiftMonth,
  weekdayIndex,
  weekdayLabels,
} from "@/lib/booking/dates";
import {
  canCheckIn,
  canCheckOut,
  type StayRules,
} from "@/lib/booking/selection";
import type { IsoDate } from "@/lib/booking/types";

type DayState =
  | "check-in"
  | "check-out"
  | "in-stay"
  | "pickable"
  // The night is free, but a stay cannot start (or end) on this date: for
  // example a single free night when the minimum stay is two.
  | "restricted"
  // The night is taken, or outside the dates open for booking.
  | "unavailable";

/**
 * Calendar for choosing a stay: the first date picked is check-in, the
 * second is check-out. Two months on wide screens, one on phones.
 *
 * Keyboard: arrow keys move a day or a week, Page Up and Page Down a month,
 * Home and End to the ends of the week, Enter or Space picks the date.
 */
export function StayCalendar({
  rules,
  firstMonth,
  lastMonth,
  checkIn,
  checkOut,
  onChange,
}: {
  rules: StayRules;
  /** The earliest and latest months that can be shown. */
  firstMonth: IsoDate;
  lastMonth: IsoDate;
  checkIn: IsoDate | null;
  checkOut: IsoDate | null;
  onChange: (checkIn: IsoDate | null, checkOut: IsoDate | null) => void;
}) {
  const [month, setMonth] = useState(() =>
    checkIn ? monthOf(checkIn) : firstMonth,
  );
  // The one date that takes keyboard focus; arrow keys move it.
  const [cursor, setCursor] = useState<IsoDate | null>(checkIn);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const pickingCheckOut = checkIn !== null && checkOut === null;

  function stateOf(date: IsoDate): DayState {
    if (date === checkIn) return "check-in";
    if (date === checkOut) return "check-out";
    if (checkIn && checkOut && date > checkIn && date < checkOut) {
      return "in-stay";
    }
    if (pickingCheckOut && canCheckOut(rules, checkIn, date)) return "pickable";
    if (canCheckIn(rules, date)) return "pickable";
    return rules.days.get(date)?.available ? "restricted" : "unavailable";
  }

  function pick(date: IsoDate) {
    if (pickingCheckOut && canCheckOut(rules, checkIn, date)) {
      onChange(checkIn, date);
    } else if (canCheckIn(rules, date)) {
      onChange(date, null);
    }
  }

  const visibleMonths = [month, addMonths(month, 1)];
  const firstDate = firstMonth;
  const lastDate = addDays(addMonths(lastMonth, 1), -1);
  // Without a cursor yet, the first date that can be picked takes focus.
  const firstPickable = visibleMonths
    .flatMap((visible) => monthWeeks(visible).flat())
    .find(
      (date): date is IsoDate => date !== null && stateOf(date) === "pickable",
    );
  const focusable =
    cursor && visibleMonths.includes(monthOf(cursor)) ? cursor : firstPickable;

  function moveCursor(target: IsoDate) {
    const date =
      target < firstDate ? firstDate : target > lastDate ? lastDate : target;
    if (monthOf(date) < month) setMonth(monthOf(date));
    // On phones only the first of the two months is on screen.
    const secondIsHidden = window.matchMedia("(width < 48rem)").matches;
    const lastVisible = secondIsHidden ? month : addMonths(month, 1);
    if (monthOf(date) > lastVisible) {
      setMonth(secondIsHidden ? monthOf(date) : addMonths(monthOf(date), -1));
    }
    moveFocus.current = true;
    setCursor(date);
  }

  // After an arrow key, focus follows the cursor to its new date.
  useEffect(() => {
    if (!moveFocus.current || !cursor) return;
    moveFocus.current = false;
    grid.current
      ?.querySelector<HTMLButtonElement>(`button[data-date="${cursor}"]`)
      ?.focus();
  }, [cursor, month]);

  function onKeyDown(event: React.KeyboardEvent) {
    const date = (event.target as HTMLElement).dataset?.date;
    if (!date) return;
    const weekday = weekdayIndex(date);
    const moves: Record<string, IsoDate> = {
      ArrowLeft: addDays(date, -1),
      ArrowRight: addDays(date, 1),
      ArrowUp: addDays(date, -7),
      ArrowDown: addDays(date, 7),
      Home: addDays(date, -weekday),
      End: addDays(date, 6 - weekday),
      PageUp: shiftMonth(date, -1),
      PageDown: shiftMonth(date, 1),
    };
    const target = moves[event.key];
    if (!target) return;
    event.preventDefault();
    moveCursor(target);
  }

  const canGoBack = month > firstMonth;
  const canGoForward = month < lastMonth;

  return (
    <div ref={grid} onKeyDown={onKeyDown}>
      <div className="flex items-center justify-between">
        <MonthButton
          label="Earlier months"
          disabled={!canGoBack}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <path d="M12 5l-5 5 5 5" />
        </MonthButton>
        <MonthButton
          label="Later months"
          disabled={!canGoForward}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <path d="M8 5l5 5-5 5" />
        </MonthButton>
      </div>

      <div className="-mt-9 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {visibleMonths.map((visible, index) => (
          <table
            key={visible}
            // The second month does not fit on a phone.
            className={`w-full table-fixed border-collapse ${index === 1 ? "hidden md:table" : ""}`}
          >
            <caption className="pb-4 font-serif text-xl font-semibold">
              {formatMonth(visible)}
            </caption>
            <thead>
              <tr>
                {weekdayLabels.map((weekday) => (
                  <th
                    key={weekday.long}
                    scope="col"
                    abbr={weekday.long}
                    className="pb-2 text-xs font-medium text-muted"
                  >
                    {weekday.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthWeeks(visible).map((week, row) => (
                <tr key={row}>
                  {week.map((date, column) =>
                    date ? (
                      <DayCell
                        key={date}
                        date={date}
                        state={stateOf(date)}
                        hasCheckOut={checkOut !== null}
                        pickingCheckOut={pickingCheckOut}
                        focusable={date === focusable}
                        onPick={() => {
                          setCursor(date);
                          pick(date);
                        }}
                      />
                    ) : (
                      <td key={column} />
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </div>
  );
}

function MonthButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      // Above the month captions, which sit on the same line.
      className="relative z-10 grid size-9 place-items-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-35"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
      >
        {children}
      </svg>
    </button>
  );
}

// The band joining check-in to check-out: full width on the nights between,
// and half width under each end.
const band: Record<DayState, string> = {
  "check-in": "bg-linear-to-r from-transparent from-50% to-sand to-50%",
  "check-out": "bg-linear-to-l from-transparent from-50% to-sand to-50%",
  "in-stay": "bg-sand",
  pickable: "",
  restricted: "",
  unavailable: "",
};

const face: Record<DayState, string> = {
  "check-in": "bg-timber font-semibold text-white",
  "check-out": "bg-timber font-semibold text-white",
  "in-stay": "cursor-pointer",
  pickable: "cursor-pointer hover:bg-sand hover:ring-1 hover:ring-ink/20",
  restricted: "cursor-not-allowed text-muted/60",
  unavailable: "cursor-not-allowed text-muted/45 line-through",
};

function DayCell({
  date,
  state,
  hasCheckOut,
  pickingCheckOut,
  focusable,
  onPick,
}: {
  date: IsoDate;
  state: DayState;
  hasCheckOut: boolean;
  pickingCheckOut: boolean;
  focusable: boolean;
  onPick: () => void;
}) {
  const description = {
    "check-in": "check-in",
    "check-out": "check-out",
    "in-stay": "part of your stay",
    pickable: pickingCheckOut ? "available" : "available for check-in",
    restricted: pickingCheckOut
      ? "not available for this stay"
      : "free, but too short a gap to check in",
    unavailable: "not available",
  }[state];
  const selected = state === "check-in" || state === "check-out";
  const pickable = state !== "restricted" && state !== "unavailable";

  return (
    <td
      className={`p-0 text-center ${state === "check-in" && !hasCheckOut ? "" : band[state]}`}
    >
      <button
        type="button"
        data-date={date}
        tabIndex={focusable ? 0 : -1}
        aria-label={`${formatFullDate(date)}, ${description}`}
        aria-pressed={selected}
        // Not `disabled`, so the arrow keys can still pass over the date and
        // a screen reader can say why it cannot be picked.
        aria-disabled={!pickable}
        onClick={pickable ? onPick : undefined}
        className={`mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full text-sm tabular-nums transition-colors ${face[state]}`}
      >
        {Number(date.slice(8))}
      </button>
    </td>
  );
}
