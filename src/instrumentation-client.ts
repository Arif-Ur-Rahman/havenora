// Runs in the browser before the site becomes interactive.
import { gaId, startAnalytics, trackBookingClicks } from "@/lib/analytics";
import { currentBooking } from "@/lib/booking/api";
import { manageBookingHref } from "@/lib/booking/config";

// First, and before analytics: take the secret of a guest's private booking
// link out of the page address, so it is never sent to Google Analytics.
currentBooking.tuckAway(manageBookingHref);

if (gaId) {
  startAnalytics(gaId);
  trackBookingClicks();
}
