import type { Metadata } from "next";
import Link from "next/link";

import { AtAGlance } from "@/components/AtAGlance";
import { BookingCards } from "@/components/BookingCards";
import { Hero } from "@/components/Hero";
import { JsonLd } from "@/components/JsonLd";
import { NearbyList } from "@/components/NearbyList";
import { PhotoMosaic } from "@/components/PhotoMosaic";
import { SectionHeading } from "@/components/SectionHeading";
import { featuredPhotos, gallery, heroPhoto } from "@/content/photos";
import { buttonClasses } from "@/components/button";
import { bookHref } from "@/components/navigation";
import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { formatList } from "@/lib/format";
import { pageMetadata, vacationRentalJsonLd } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  description: property.summary,
  path: "/",
  photo: heroPhoto,
});

export default function HomePage() {
  const { location } = property;
  const preview = featuredPhotos.filter((photo) => photo !== heroPhoto);
  const platforms = formatList(
    property.bookingPlatforms.map((platform) => platform.name),
  );

  return (
    <>
      <JsonLd data={vacationRentalJsonLd()} />
      <Hero />

      <section
        aria-labelledby="highlights-title"
        className="page-container py-16 sm:py-24"
      >
        <AtAGlance />
        <SectionHeading
          id="highlights-title"
          eyebrow="Highlights"
          title="Space to spread out, with the comforts of home"
          className="mt-20 sm:mt-28"
        />
        <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {property.highlights.map((highlight) => (
            <li key={highlight.title} className="border-t border-line pt-6">
              <h3 className="font-serif text-xl font-semibold">
                {highlight.title}
              </h3>
              <p className="mt-2 leading-relaxed text-muted">
                {highlight.text}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="photos-title"
        className="page-container pb-20 sm:pb-28"
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            id="photos-title"
            eyebrow="Inside"
            title="Take a look around"
          />
          <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm font-semibold text-timber">
            <Link href="/gallery" className="hover:text-timber-dark">
              See all {gallery.length} photos <span aria-hidden="true">→</span>
            </Link>
            <Link href="/the-home" className="hover:text-timber-dark">
              Walk through the home <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="mt-10">
          <PhotoMosaic photos={preview} />
        </div>
      </section>

      <section aria-labelledby="book-title" className="bg-sand py-20 sm:py-28">
        <div className="page-container">
          <SectionHeading
            id="book-title"
            eyebrow="Book your stay"
            title={
              directBooking
                ? "Book direct, or on the platform you prefer"
                : "Book on the platform you prefer"
            }
            intro={
              directBooking
                ? `Check our calendar and book ${property.name} directly with us. It is also listed on ${platforms}, each with its own prices and availability.`
                : `${property.name} is listed on ${platforms}. Each one shows its own prices and availability for your dates.`
            }
          />
          {directBooking && (
            <Link href={bookHref} className={buttonClasses("primary", "mt-8")}>
              Check dates and book direct
            </Link>
          )}
          <div className="mt-10">
            <BookingCards />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="location-title"
        className="page-container py-20 sm:py-28"
      >
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeading
              id="location-title"
              eyebrow="Location"
              title={`In ${location.suburb}, ${location.region}`}
              intro="We share the exact address with guests once they have booked. Travel times are approximate."
            />
            <Link
              href="/location"
              className="mt-6 inline-block text-sm font-semibold text-timber hover:text-timber-dark"
            >
              See the map and what is nearby <span aria-hidden="true">→</span>
            </Link>
          </div>
          <NearbyList />
        </div>
      </section>
    </>
  );
}
