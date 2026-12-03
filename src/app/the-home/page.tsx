import type { Metadata } from "next";

import { AmenityGrid } from "@/components/AmenityGrid";
import { AtAGlance } from "@/components/AtAGlance";
import { BookingBand } from "@/components/BookingBand";
import { CheckIcon } from "@/components/CheckIcon";
import { PageHeader } from "@/components/PageHeader";
import { RoomPhotos } from "@/components/RoomPhotos";
import { SectionHeading } from "@/components/SectionHeading";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "The Home",
  description: `Room by room through ${property.name} in ${property.location.suburb}: sleeping arrangements for ${property.guests} guests and the full list of amenities.`,
  path: "/the-home",
  photo: photos["kitchen-01"],
});

export default function TheHomePage() {
  return (
    <>
      <PageHeader
        eyebrow="The home"
        title={`Inside ${property.name}`}
        intro={property.description}
      />
      <div className="page-container">
        <AtAGlance />
      </div>

      <section
        aria-labelledby="rooms-title"
        className="page-container py-20 sm:py-28"
      >
        <SectionHeading
          id="rooms-title"
          eyebrow="Room by room"
          title="A walk through the home"
        />
        <nav aria-label="Rooms" className="mt-8">
          <ul className="flex flex-wrap gap-2">
            {property.rooms.map((room) => (
              <li key={room.id}>
                <a
                  href={`#${room.id}`}
                  className="inline-block rounded-full border border-line bg-white px-4 py-2 text-sm transition-colors hover:border-ink/30"
                >
                  {room.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-16 space-y-20 sm:space-y-28">
          {property.rooms.map((room, index) => (
            <div
              key={room.id}
              id={room.id}
              className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14"
            >
              <div
                className={`lg:col-span-7 ${index % 2 === 1 ? "lg:order-last" : ""}`}
              >
                <RoomPhotos photos={room.photos} />
              </div>
              <div className="lg:col-span-5">
                <p aria-hidden="true" className="eyebrow text-timber">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 font-serif text-3xl font-semibold tracking-tight">
                  {room.name}
                </h3>
                <p className="mt-4 text-lg leading-relaxed text-muted">
                  {room.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="sleeping-title"
        className="bg-sand py-20 sm:py-28"
      >
        <div className="page-container">
          <SectionHeading
            id="sleeping-title"
            eyebrow="Sleeping"
            title="Sleeping arrangements"
            intro={`Beds for up to ${property.guests} guests.`}
          />
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {property.sleeping.map((space) => (
              <li key={space.room} className="rounded-2xl bg-white p-5">
                <p className="text-sm text-muted">{space.room}</p>
                <p className="mt-2 font-serif text-xl leading-snug font-semibold">
                  {space.bed}
                </p>
                {space.sleeps > 0 && (
                  <p className="mt-3 text-sm font-medium text-sage-dark">
                    Sleeps {space.sleeps}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <ul className="mt-8 flex flex-col gap-3 text-sm sm:flex-row sm:flex-wrap sm:gap-x-8">
            {property.sleepingNotes.map((note) => (
              <li key={note} className="flex gap-2">
                <CheckIcon className="mt-0.5 text-sage-dark" />
                {note}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        aria-labelledby="amenities-title"
        className="page-container pt-20 sm:pt-28"
      >
        <SectionHeading
          id="amenities-title"
          eyebrow="Amenities"
          title="Everything in the home"
        />
        <div className="mt-12">
          <AmenityGrid />
        </div>
      </section>

      <BookingBand />
    </>
  );
}
