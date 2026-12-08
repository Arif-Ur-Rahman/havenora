import { propertySlug } from "./config";
import type {
  Availability,
  Booking,
  BookingCreated,
  GuestDetails,
  PropertyInfo,
  Quote,
  Stay,
} from "./types";

/**
 * Calls to the booking API. The browser always calls this site's own /api
 * path; next.config.ts passes the request on to the API server.
 */

/** A refusal from the API, with a message written for the visitor. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Anything else the API sent, such as `fields` or the new `total`. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Messages for individual form fields, when the API checked a form. */
  get fields(): Record<string, string> {
    return (this.details.fields as Record<string, string>) ?? {};
  }
}

const unreachable =
  "We could not reach the booking system. Please check your connection and try again.";

export async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: {
        ...(options.body !== undefined && {
          "Content-Type": "application/json",
        }),
        ...options.headers,
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError(0, "unreachable", unreachable);
  }

  if (response.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Not JSON: the API is down and the proxy answered instead.
  }
  if (response.ok && data !== null) return data as T;

  const error =
    data && typeof data === "object" && "error" in data
      ? (data.error as { code?: string; message?: string })
      : null;
  if (error?.code && error.message) {
    const { code, message, ...details } = error;
    throw new ApiError(response.status, code, message, details);
  }
  throw new ApiError(response.status, "unreachable", unreachable);
}

const property = `/properties/${propertySlug}`;
const withToken = (token: string) => ({ "X-Booking-Token": token });

export const bookingApi = {
  property: (signal?: AbortSignal) =>
    request<PropertyInfo>(property, { signal }),

  availability: (signal?: AbortSignal) =>
    request<Availability>(`${property}/availability`, { signal }),

  quote: (stay: Stay, signal?: AbortSignal) =>
    request<Quote>(`${property}/quote`, { body: stay, signal }),

  createBooking: (stay: Stay, guest: GuestDetails, expectedTotal: number) =>
    request<BookingCreated>(`${property}/bookings`, {
      body: {
        ...stay,
        ...guest,
        agree_to_terms: true,
        expected_total: expectedTotal,
      },
    }),

  booking: (reference: string, token: string, signal?: AbortSignal) =>
    request<Booking>(`/bookings/${encodeURIComponent(reference)}`, {
      headers: withToken(token),
      signal,
    }),

  cancelBooking: (reference: string, token: string, reason = "") =>
    request<Booking>(`/bookings/${encodeURIComponent(reference)}/cancel`, {
      body: { reason },
      headers: withToken(token),
    }),
};

/**
 * The booking this browser tab is dealing with: its reference and the secret
 * from the guest's private link.
 *
 * The secret arrives in the page address (from the email, or coming back
 * from the payment page). tuckAway() moves it into the tab's session storage
 * at once and removes it from the address, so it is never recorded by
 * analytics, left in the browser's history or sent to another site. It also
 * lets the Book page notice dates the visitor is still holding.
 */
const key = "havenora:booking";

export interface BookingLink {
  reference: string;
  token: string;
  /** The guest has just come back from paying. */
  paid?: boolean;
}

function parse(value: string | null): BookingLink | null {
  try {
    const link = JSON.parse(value ?? "null");
    return link?.reference && link?.token ? link : null;
  } catch {
    return null;
  }
}

function fromAddress(): BookingLink | null {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get("ref");
  const token = params.get("token");
  return reference && token
    ? { reference, token, paid: params.get("paid") === "1" }
    : null;
}

export const currentBooking = {
  /**
   * As stored text, for React's useSyncExternalStore. Empty when there is
   * none. The address is the fallback when storage is unavailable.
   */
  snapshot(): string {
    try {
      const stored = sessionStorage.getItem(key);
      if (parse(stored)) return stored!;
    } catch {
      // Storage is unavailable (some private modes).
    }
    const link = fromAddress();
    return link ? JSON.stringify(link) : "";
  },
  parse,
  get(): BookingLink | null {
    return parse(currentBooking.snapshot());
  },
  set(link: BookingLink) {
    try {
      sessionStorage.setItem(key, JSON.stringify(link));
    } catch {
      // The hold still expires by itself, and the email has the link.
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Nothing to clear.
    }
  },
  /** Call before anything else runs on the page (instrumentation-client.ts). */
  tuckAway(manageBookingPath: string) {
    if (window.location.pathname !== manageBookingPath) return;
    const link = fromAddress();
    if (!link) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(link));
    } catch {
      return; // Leave the address alone so the page can still read it.
    }
    window.history.replaceState(window.history.state, "", manageBookingPath);
  },
};
