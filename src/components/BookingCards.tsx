import { property } from "@/content/property";

import { BookingButton } from "./BookingButton";
import { CheckIcon } from "./CheckIcon";

/** One card per booking platform, in the order set in property.ts. */
export function BookingCards({
  headingLevel = "h3",
}: {
  /** Use "h2" when the cards sit directly under the page title. */
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {property.bookingPlatforms.map((platform) => (
        <li
          key={platform.id}
          className="flex flex-col rounded-2xl border border-line bg-white p-6"
        >
          <Heading className="font-serif text-2xl font-semibold">
            {platform.name}
          </Heading>
          {platform.benefit && (
            <p className="mt-3 flex gap-2 text-sm text-sage-dark">
              <CheckIcon className="mt-0.5" />
              {platform.benefit}
            </p>
          )}
          <div className="mt-auto pt-6">
            <BookingButton platform={platform} className="w-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}
