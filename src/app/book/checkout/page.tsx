import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/booking/CheckoutForm";
import { Loading, Notice } from "@/components/booking/Notice";
import { PageHeader } from "@/components/PageHeader";
import { directBooking } from "@/lib/booking/config";

export const metadata: Metadata = {
  title: "Your details",
  // A step in a booking, not a page to find in a search engine.
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <>
      <PageHeader
        eyebrow="Book"
        title="Confirm your stay"
        intro="Check your dates and tell us who is booking. Payment is the next step."
      />
      <section
        aria-label="Booking details"
        className="page-container pb-20 sm:pb-28"
      >
        {directBooking ? (
          // The form reads the dates from the page address, which is only
          // known in the browser.
          <Suspense fallback={<Loading label="Loading your booking…" />}>
            <CheckoutForm />
          </Suspense>
        ) : (
          <Notice title="Online booking is not available">
            Please use one of the booking platforms on the Book page.
          </Notice>
        )}
      </section>
    </>
  );
}
