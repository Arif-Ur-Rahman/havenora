import Link from "next/link";

import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { formatList } from "@/lib/format";

import { buttonClasses } from "./button";
import { bookHref } from "./navigation";

/** Closing call to book, at the end of a page. */
export function BookingBand() {
  const platforms = formatList(
    property.bookingPlatforms.map((platform) => platform.name),
  );

  return (
    <section
      aria-labelledby="booking-band-title"
      className="page-container py-16 sm:py-24"
    >
      <div className="rounded-3xl bg-sand px-6 py-12 text-center sm:px-12 sm:py-16">
        <h2
          id="booking-band-title"
          className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          Ready to stay?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-muted">
          {directBooking
            ? `Check dates and prices and book directly with us, or on ${platforms}.`
            : `Check dates and prices on ${platforms}.`}
        </p>
        <Link href={bookHref} className={buttonClasses("primary", "mt-8")}>
          Book your stay
        </Link>
      </div>
    </section>
  );
}
