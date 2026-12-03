import { property } from "@/content/property";

import { CheckIcon } from "./CheckIcon";

/** Every amenity, in the groups set in property.ts. */
export function AmenityGrid() {
  return (
    <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {property.amenities.map((group) => (
        <div key={group.id} className="border-t border-line pt-6">
          <h3 className="font-serif text-xl font-semibold">{group.title}</h3>
          <ul className="mt-4 space-y-2.5 text-[0.95rem] leading-snug">
            {group.items.map((item) => (
              <li key={item} className="flex gap-3">
                <CheckIcon className="mt-0.5 text-sage-dark" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
