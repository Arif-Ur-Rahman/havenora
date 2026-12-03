import type { Metadata } from "next";

import { BookingCards } from "@/components/BookingCards";
import { PageHeader } from "@/components/PageHeader";
import { property } from "@/content/property";
import { formatList } from "@/lib/format";

const platforms = formatList(
  property.bookingPlatforms.map((platform) => platform.name),
);

export const metadata: Metadata = {
  title: "Book your stay",
  description: `Book ${property.name} in ${property.location.suburb} on ${platforms}. Each platform shows its own prices and availability.`,
};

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
        <dl className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-3">
          {notes.map((note) => (
            <div key={note.term} className="border-t border-line pt-5">
              <dt className="font-medium">{note.term}</dt>
              <dd className="mt-2 leading-relaxed text-muted">{note.detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
