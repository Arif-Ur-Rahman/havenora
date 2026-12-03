import { property } from "@/content/property";

import { MapFrame } from "./MapFrame";

/** How far the map reaches either side of the suburb centre, in degrees. */
const SPAN = { latitude: 0.035, longitude: 0.06 };

/**
 * OpenStreetMap of the suburb and the area around it, with no marker. It is
 * centred on the middle of the suburb, never on the home.
 */
export function SuburbMap() {
  const { suburb, state, postcode, mapCentre } = property.location;
  const { latitude, longitude } = mapCentre;
  const bbox = [
    longitude - SPAN.longitude,
    latitude - SPAN.latitude,
    longitude + SPAN.longitude,
    latitude + SPAN.latitude,
  ]
    .map((value) => value.toFixed(4))
    .join(",");
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik`;
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${suburb} ${state} ${postcode}`)}`;

  return (
    <figure>
      <MapFrame
        src={embedUrl}
        title={`Map of ${suburb} and the surrounding area`}
      />
      <figcaption className="mt-3 flex flex-col gap-2 text-sm text-muted sm:flex-row sm:justify-between sm:gap-6">
        <span>The map shows the suburb, not the home.</span>
        <a
          href={searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-timber hover:text-timber-dark"
        >
          Open {suburb} in Google Maps
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </figcaption>
    </figure>
  );
}
