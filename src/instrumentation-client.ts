// Runs in the browser before the site becomes interactive.
import { gaId, startAnalytics, trackBookingClicks } from "@/lib/analytics";

if (gaId) {
  startAnalytics(gaId);
  trackBookingClicks();
}
