/**
 * Shapes of the booking API's answers (backend/app/schemas.py). Money is a
 * whole number of cents. Dates are "YYYY-MM-DD"; a stay or range runs from
 * its first date up to, but not including, its last.
 */

export type IsoDate = string;

export interface PropertyInfo {
  slug: string;
  name: string;
  currency: string;
  timezone: string;
  max_guests: number;
  /** "15:00:00" */
  check_in_time: string;
  check_out_time: string;
  is_bookable: boolean;
  min_nights: number;
  max_nights: number;
  cleaning_fee: number;
  weekly_discount_percent: number;
  monthly_discount_percent: number;
  cancellation_policy: string;
  today: IsoDate;
  first_bookable: IsoDate;
  last_bookable: IsoDate;
  hold_minutes: number;
}

export interface Day {
  date: IsoDate;
  /** The night starting on this date can be booked. */
  available: boolean;
  rate: number;
  /** Shortest stay when checking in on this date. */
  min_nights: number;
}

export interface Availability {
  start: IsoDate;
  end: IsoDate;
  days: Day[];
}

export interface NightRate {
  date: IsoDate;
  rate: number;
}

export interface PriceBreakdown {
  currency: string;
  nightly_rates: NightRate[];
  nightly_total: number;
  discount: number;
  discount_label: string | null;
  cleaning_fee: number;
  total: number;
}

export interface Quote extends PriceBreakdown {
  check_in: IsoDate;
  check_out: IsoDate;
  nights: number;
  guests: number;
  cancellation_policy: string;
}

export interface Stay {
  check_in: IsoDate;
  check_out: IsoDate;
  guests: number;
}

export interface GuestDetails {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  message: string;
}

export interface BookingCreated {
  reference: string;
  token: string;
  payment_url: string;
  hold_expires_at: string;
}

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "expired";

export interface Booking extends PriceBreakdown {
  reference: string;
  property_name: string;
  /** The property's time zone, such as "Australia/Melbourne". */
  timezone: string;
  status: BookingStatus;
  check_in: IsoDate;
  check_out: IsoDate;
  nights: number;
  guests: number;
  check_in_time: string;
  check_out_time: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  payment_url: string | null;
  hold_expires_at: string | null;
  refund_amount: number;
  refund_status: "none" | "pending" | "sent";
  cancellation: {
    can_cancel: boolean;
    refund_if_cancelled_now: number;
    free_until: string | null;
    policy: string;
  };
  arrival_details: string | null;
}

// --- Admin -------------------------------------------------------------------

export interface PropertySettings {
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  max_guests: number;
  check_in_time: string;
  check_out_time: string;
  is_bookable: boolean;
  base_nightly_rate: number;
  weekend_nightly_rate: number | null;
  cleaning_fee: number;
  min_nights: number;
  max_nights: number;
  min_advance_days: number;
  max_advance_days: number;
  weekly_discount_percent: number;
  monthly_discount_percent: number;
  free_cancellation_days: number;
  late_cancellation_refund_percent: number;
  arrival_details: string | null;
  ical_export_url: string;
  cancellation_policy: string;
}

export interface DateRange {
  start_date: IsoDate;
  end_date: IsoDate;
}

export interface RateRule extends DateRange {
  id: number;
  label: string;
  nightly_rate: number;
  min_nights: number | null;
}

export interface Block extends DateRange {
  id: number;
  reason: string | null;
}

export interface CalendarFeed {
  id: number;
  name: string;
  url: string;
  is_active: boolean;
  last_synced_at: string | null;
  last_status: "ok" | "error" | null;
  last_error: string | null;
  event_count: number;
}

export interface FeedSync {
  ok: boolean;
  event_count: number;
  error: string | null;
  feed: CalendarFeed;
}

export interface AdminBooking extends PriceBreakdown {
  id: number;
  reference: string;
  status: BookingStatus;
  check_in: IsoDate;
  check_out: IsoDate;
  nights: number;
  guests: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  message: string | null;
  refund_amount: number;
  created_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  hold_expires_at: string | null;
  payment: {
    provider: string;
    status: "created" | "paid" | "expired" | "refund_pending" | "refunded";
    amount: number;
    refunded_amount: number;
    refund_due: number;
    payment_id: string | null;
  } | null;
  refundable: number;
  policy_refund: number;
  cancellation_policy: string;
  has_conflict: boolean;
}

export interface AdminCalendar {
  start: IsoDate;
  end: IsoDate;
  today: IsoDate;
  days: Day[];
  bookings: {
    id: number;
    reference: string;
    status: BookingStatus;
    check_in: IsoDate;
    check_out: IsoDate;
    guest_name: string;
    guests: number;
  }[];
  blocks: Block[];
  external: {
    feed_name: string;
    start_date: IsoDate;
    end_date: IsoDate;
    summary: string | null;
  }[];
}
