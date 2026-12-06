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
    // Up to three cards a row. A shorter last row is centred, so any number
    // of platforms lines up.
    <ul className="flex flex-wrap justify-center gap-4">
      {property.bookingPlatforms.map((platform) => (
        <li
          key={platform.id}
          className="flex w-full flex-col rounded-2xl border border-line bg-white p-6 sm:w-[calc((100%_-_1rem)/2)] lg:w-[calc((100%_-_2rem)/3)]"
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
