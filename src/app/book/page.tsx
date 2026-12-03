import type { Metadata } from "next";

import { BookingCards } from "@/components/BookingCards";
import { InfoList } from "@/components/InfoList";
import { PageHeader } from "@/components/PageHeader";
import { bookHref } from "@/components/navigation";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { formatList } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

const platforms = formatList(
  property.bookingPlatforms.map((platform) => platform.name),
);

export const metadata: Metadata = pageMetadata({
  title: "Book your stay",
  description: `Book ${property.name} in ${property.location.suburb} on ${platforms}. Each platform shows its own prices and availability.`,
  path: bookHref,
  photo: photos["bedroom-01"],
});

const notes = [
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
  {
    term: "Address",
    detail:
      "We share the exact address and arrival instructions once you have booked.",
  },
];

export default function BookPage() {
  return (
    <>
      <PageHeader
        eyebrow="Book"
        title="Book your stay"
        intro={`${property.name} is listed on ${platforms}. Choose the one you prefer: it handles availability, prices and payment.`}
      />

      <section aria-label="Booking platforms" className="page-container">
        <BookingCards headingLevel="h2" />
      </section>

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
          <InfoList items={notes} />
        </div>
      </section>
    </>
  );
}
