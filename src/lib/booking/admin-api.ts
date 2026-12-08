import { ApiError, request } from "./api";
import { propertySlug } from "./config";
import type {
  AdminBooking,
  AdminCalendar,
  Block,
  CalendarFeed,
  DateRange,
  FeedSync,
  IsoDate,
  PropertySettings,
  RateRule,
} from "./types";

/**
 * Calls to the owner's side of the booking API. They rely on the session
 * cookie set at sign-in, which the browser sends by itself.
 */

/** Fired on the window when the API says the session has ended. */
export const signedOutEvent = "havenora:admin-signed-out";

async function call<T>(...args: Parameters<typeof request>): Promise<T> {
  try {
    return await request<T>(...args);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      window.dispatchEvent(new Event(signedOutEvent));
    }
    throw error;
  }
}

const property = `/admin/properties/${propertySlug}`;
const post = { method: "POST" };
const remove = { method: "DELETE" };

export type BookingFilter =
  "upcoming" | "past" | "cancelled" | "unpaid" | "all";

export type SettingsChanges = Partial<
  Omit<PropertySettings, "slug" | "ical_export_url" | "cancellation_policy">
>;

export const adminApi = {
  // Not through call(): being signed out is the expected answer here.
  me: () => request<{ email: string }>("/admin/me"),
  login: (email: string, password: string) =>
    request<{ email: string }>("/admin/login", { body: { email, password } }),
  logout: () => request<void>("/admin/logout", post),

  settings: () => call<PropertySettings>(property),
  updateSettings: (changes: SettingsChanges) =>
    call<PropertySettings>(property, { method: "PATCH", body: changes }),
  replaceExportAddress: () =>
    call<PropertySettings>(`${property}/calendar-export-token`, post),

  bookings: (show: BookingFilter, search: string) =>
    call<AdminBooking[]>(
      `${property}/bookings?show=${show}&q=${encodeURIComponent(search)}`,
    ),
  cancelBooking: (
    id: number,
    body: { refund_amount: number; reason: string; notify_guest: boolean },
  ) => call<AdminBooking>(`/admin/bookings/${id}/cancel`, { body }),
  retryRefund: (id: number) =>
    call<AdminBooking>(`/admin/bookings/${id}/retry-refund`, post),
  resendConfirmation: (id: number) =>
    call<void>(`/admin/bookings/${id}/resend-confirmation`, post),

  calendar: (start: IsoDate, end: IsoDate) =>
    call<AdminCalendar>(`${property}/calendar?start=${start}&end=${end}`),

  blocks: () => call<Block[]>(`${property}/blocks`),
  createBlock: (body: DateRange & { reason: string }) =>
    call<Block>(`${property}/blocks`, { body }),
  deleteBlock: (id: number) => call<void>(`/admin/blocks/${id}`, remove),

  rateRules: () => call<RateRule[]>(`${property}/rate-rules`),
  createRateRule: (body: Omit<RateRule, "id">) =>
    call<RateRule>(`${property}/rate-rules`, { body }),
  deleteRateRule: (id: number) => call<void>(`/admin/rate-rules/${id}`, remove),

  feeds: () => call<CalendarFeed[]>(`${property}/calendar-feeds`),
  createFeed: (body: { name: string; url: string }) =>
    call<FeedSync>(`${property}/calendar-feeds`, { body }),
  syncFeed: (id: number) =>
    call<FeedSync>(`/admin/calendar-feeds/${id}/sync`, post),
  deleteFeed: (id: number) => call<void>(`/admin/calendar-feeds/${id}`, remove),
};

/** The message to show for anything thrown by a call above. */
export function messageOf(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Something went wrong. Please try again.";
}
