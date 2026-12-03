import type { Metadata } from "next";

import { BookingBand } from "@/components/BookingBand";
import { Gallery } from "@/components/Gallery";
import { PageHeader } from "@/components/PageHeader";
import { gallery, photos } from "@/content/photos";
import { property } from "@/content/property";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Gallery",
  description: `${gallery.length} photos of ${property.name} in ${property.location.suburb}: outside, the two living areas, kitchen, bedrooms, bathrooms and home office.`,
  path: "/gallery",
  photo: photos["outside-04"],
});

export default function GalleryPage() {
  return (
    <>
      <PageHeader
        eyebrow="Gallery"
        title={`${property.name} in photos`}
        intro="Choose an area to narrow the photos down, and select any photo to see it full screen."
      />
      <section aria-label="Photos" className="page-container">
        <Gallery />
      </section>
      <BookingBand />
    </>
  );
}
