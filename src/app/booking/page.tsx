import type { Metadata } from "next";

import { ManageBooking } from "@/components/booking/ManageBooking";
import { Notice } from "@/components/booking/Notice";
import { PageHeader } from "@/components/PageHeader";
import { directBooking } from "@/lib/booking/config";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
  // A guest arrives here with a private link. Its secret is taken out of the
  // page address as the page loads (src/instrumentation-client.ts); this also
  // keeps the address out of the "Referer" sent to any other site.
  referrer: "no-referrer",
};

export default function ManageBookingPage() {
  return (
    <>
      <PageHeader eyebrow="Your booking" title="Your stay at Havenora" />
      <section
        aria-label="Your booking"
        className="page-container pb-20 sm:pb-28"
      >
        {directBooking ? (
          <ManageBooking />
        ) : (
          <Notice title="Online booking is not available">
            Bookings made on a booking platform are managed on that platform.
          </Notice>
        )}
      </section>
    </>
  );
}
