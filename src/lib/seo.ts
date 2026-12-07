import type { Metadata } from "next";

import { gallery, heroPhoto } from "@/content/photos";
import { property } from "@/content/property";
import type { Photo } from "@/content/types";

/**
 * The site's main address. Set SITE_URL (for example https://havenora.com.au)
 * once the domain is connected. Until then Vercel's production address is
 * used, or localhost on a developer's machine.
 */
export const siteUrl = new URL(
  process.env.SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000"),
);

/**
 * Search engines are kept out until SITE_URL is set, so the interim and
 * preview addresses are never indexed before launch.
 */
export const allowIndexing = Boolean(process.env.SITE_URL);

export function absoluteUrl(path: string) {
  return new URL(path, siteUrl).toString();
}

const { name, location } = property;

/** Title for the Home page, and for any page that does not set its own. */
export const defaultTitle = `${name} | Short-stay home in ${location.suburb}, ${location.state}`;

/** Adds the site name to a page title: "Gallery | Havenora". */
export const titleTemplate = `%s | ${name}`;

/**
 * Title, description, canonical address and link preview for one page.
 * Leave out `title` on the Home page to use the default title.
 */
export function pageMetadata({
  title,
  description,
  path,
  photo = heroPhoto,
}: {
  title?: string;
  description: string;
  path: string;
  /** Shown when the page is shared on Facebook and other sites. */
  photo?: Photo;
}): Metadata {
  const fullTitle = title ? titleTemplate.replace("%s", title) : defaultTitle;
  const image = {
    url: photo.src.src,
    width: photo.src.width,
    height: photo.src.height,
    alt: photo.alt,
  };

  return {
    title: title ?? { absolute: defaultTitle },
    description,
    alternates: { canonical: path },
    // Set in full on every page: Next.js replaces these objects rather than
    // merging them with the layout's.
    openGraph: {
      type: "website",
      siteName: name,
      locale: "en_AU",
      url: path,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image],
    },
  };
}

/**
 * schema.org VacationRental data for search engines. The address stops at
 * the suburb: no street, number or coordinates.
 */
export function vacationRentalJsonLd() {
  const { contact, bookingPlatforms } = property;
  const sameAs = [
    ...bookingPlatforms.map((platform) => platform.url),
    contact.facebook,
    contact.instagram,
  ].filter((url): url is string => Boolean(url));

  return {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    name,
    alternateName: property.listingTitle,
    description: property.summary,
    url: absoluteUrl("/"),
    image: gallery.map((photo) => absoluteUrl(photo.src.src)),
    address: {
      "@type": "PostalAddress",
      addressLocality: location.suburb,
      addressRegion: location.state,
      postalCode: location.postcode,
      addressCountry: "AU",
    },
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      occupancy: { "@type": "QuantitativeValue", maxValue: property.guests },
      numberOfBedrooms: property.bedrooms,
      numberOfBathroomsTotal: property.bathrooms,
      bed: property.sleeping
        .filter((space) => space.sleeps > 0)
        .map((space) => ({
          "@type": "BedDetails",
          numberOfBeds: 1,
          typeOfBed: space.bed,
        })),
    },
    ...(contact.email && { email: contact.email }),
    ...(sameAs.length > 0 && { sameAs }),
  };
}
