import { property } from "@/content/property";
import type { NearbyCategory } from "@/content/types";

const categoryLabels: Record<NearbyCategory, string> = {
  shopping: "Shopping",
  attraction: "Attraction",
  transport: "Train station",
  airport: "Airport",
  city: "City",
};

/** Nearby places with approximate travel times, in the order set in property.ts. */
export function NearbyList({
  showCategory = false,
}: {
  /** Adds a small label such as "Attraction" above each name. */
  showCategory?: boolean;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {property.nearby.map((place) => (
        <li
          key={place.name}
          className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
        >
          <span className="sm:shrink-0">
            {showCategory && (
              <span className="block text-xs font-medium text-sage-dark">
                {categoryLabels[place.category]}
              </span>
            )}
            <span className="font-medium">{place.name}</span>
          </span>
          <span className="text-sm text-muted sm:text-right">
            {place.travelTime}
          </span>
        </li>
      ))}
    </ul>
  );
}
