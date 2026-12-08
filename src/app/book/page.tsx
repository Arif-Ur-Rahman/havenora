import type { Metadata } from "next";

import { BookingCards } from "@/components/BookingCards";
import { BookingWidget } from "@/components/booking/BookingWidget";
import { InfoList } from "@/components/InfoList";
import { PageHeader } from "@/components/PageHeader";
import { bookHref } from "@/components/navigation";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { formatList } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

const platforms = formatList(
  property.bookingPlatforms.map((platform) => platform.name),
);

export const metadata: Metadata = pageMetadata({
  title: "Book your stay",
  description: directBooking
    ? `Check availability and prices and book ${property.name} in ${property.location.suburb} directly, or book on ${platforms}.`
    : `Book ${property.name} in ${property.location.suburb} on ${platforms}. Each platform shows its own prices and availability.`,
  path: bookHref,
  photo: photos["bedroom-01"],
});

const address = {
  term: "Address",
  detail:
    "We share the exact address and arrival instructions once you have booked.",
};

const platformNotes = [
  {
    term: "Prices",
    detail:
      "Prices change by platform and by date, so each platform shows its current price when you check your dates.",
  },
  {
    term: "Cancellation",
    detail:
      "The policy depends on the platform you book with, so please check it before booking.",
  },
  address,
];

const directNotes = [
  {
    term: "Prices",
    detail:
      "The calendar shows our own price for your dates. Each platform sets its own price and fees, so the total there may differ.",
  },
  {
    term: "Payment and cancellation",
    detail:
      "You pay by card on a secure payment page, and the cancellation terms are shown before you pay. A booking made on a platform follows that platform's policy.",
  },
  address,
];

export default function BookPage() {
  return (
    <>
      <PageHeader
        eyebrow="Book"
        title="Book your stay"
        intro={
          directBooking
            ? "Choose your dates to see the price and book directly with us. If you prefer a booking platform, they are listed further down."
            : `${property.name} is listed on ${platforms}. Choose the one you prefer: it handles availability, prices and payment.`
        }
      />

      {directBooking && (
        <section aria-labelledby="direct-title" className="page-container">
          <h2 id="direct-title" className="sr-only">
            Book directly with us
          </h2>
          <BookingWidget />
        </section>
      )}

      {directBooking ? (
        <section
          aria-labelledby="platforms-title"
          className="page-container pt-16 sm:pt-24"
        >
          <h2
            id="platforms-title"
            className="font-serif text-2xl font-semibold tracking-tight"
          >
            Or book on a platform
          </h2>
          <p className="mt-2 max-w-2xl leading-relaxed text-muted">
            {property.name} is also listed on {platforms}. Each one handles its
            own availability, prices and payment.
          </p>
          <div className="mt-6">
            <BookingCards headingLevel="h3" />
          </div>
        </section>
      ) : (
        <section aria-label="Booking platforms" className="page-container">
          <BookingCards headingLevel="h2" />
        </section>
      )}

      <section
        aria-labelledby="before-title"
        className="page-container py-16 sm:py-24"
      >
        <h2
          id="before-title"
          className="font-serif text-2xl font-semibold tracking-tight"
        >
          Before you book
        </h2>
        <div className="mt-6">
          <InfoList items={directBooking ? directNotes : platformNotes} />
        </div>
      </section>
    </>
  );
}
