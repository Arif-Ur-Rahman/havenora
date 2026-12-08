/**
 * Direct booking is on when the site is built with BOOKING_API_URL set (see
 * next.config.ts). When it is off, nothing on the site mentions it and the
 * booking pages say that online booking is not available.
 */
export const directBooking = process.env.NEXT_PUBLIC_DIRECT_BOOKING === "1";

/** The property's id in the booking API. */
export const propertySlug = "havenora";

export const checkoutHref = "/book/checkout";
export const manageBookingHref = "/booking";
export const adminHref = "/admin";
