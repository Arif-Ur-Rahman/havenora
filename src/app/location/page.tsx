import type { Metadata } from "next";

import { BookingBand } from "@/components/BookingBand";
import { InfoList } from "@/components/InfoList";
import { NearbyList } from "@/components/NearbyList";
import { PageHeader } from "@/components/PageHeader";
import { SuburbMap } from "@/components/SuburbMap";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { pageMetadata } from "@/lib/seo";

const { name, location } = property;

export const metadata: Metadata = pageMetadata({
  title: "Location",
  description: `${name} is in ${location.suburb}, ${location.state} ${location.postcode}, in ${location.region}: a map of the area, nearby places and travel times to Werribee, Avalon Airport and Melbourne's CBD.`,
  path: "/location",
  photo: photos["outside-01"],
});

const notes = [
  {
    term: "Address",
    detail:
      "We share the exact address and arrival instructions once you have booked.",
  },
  {
    term: "Parking",
    detail: "A secure single-car garage and driveway parking at the home.",
  },
  {
    term: "Travel times",
    detail: "Times are approximate and depend on traffic and train timetables.",
  },
];

export default function LocationPage() {
  return (
    <>
      <PageHeader
        eyebrow="Location"
        title={`In ${location.suburb}, ${location.region}`}
        intro={`${name} is in ${location.suburb}, ${location.state} ${location.postcode}, with shopping a few minutes away and Werribee's attractions, Avalon Airport and the train to Melbourne within easy reach.`}
      />

      <div className="page-container grid gap-12 lg:grid-cols-12 lg:gap-16">
        <section aria-label="Map" className="lg:col-span-7">
          <SuburbMap />
        </section>
        <section aria-labelledby="nearby-title" className="lg:col-span-5">
          <h2
            id="nearby-title"
            className="font-serif text-2xl font-semibold tracking-tight"
          >
            Nearby
          </h2>
          <div className="mt-6">
            <NearbyList showCategory />
          </div>
        </section>
      </div>

      <section
        aria-labelledby="know-title"
        className="page-container pt-16 sm:pt-24"
      >
        <h2
          id="know-title"
          className="font-serif text-2xl font-semibold tracking-tight"
        >
          Good to know
        </h2>
        <div className="mt-6">
          <InfoList items={notes} />
        </div>
      </section>

      <BookingBand />
    </>
  );
}
