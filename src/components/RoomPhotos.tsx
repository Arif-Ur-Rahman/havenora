import Image from "next/image";

import type { Photo } from "@/content/types";

/**
 * A room's photos: the first one large with the rest in a row below it, or
 * two side by side when there are only two.
 */
export function RoomPhotos({ photos }: { photos: Photo[] }) {
  if (photos.length === 2) {
    return (
      <ul className="grid grid-cols-2 gap-2 sm:gap-3">
        {photos.map((photo) => (
          <li
            key={photo.src.src}
            className="relative aspect-[4/5] overflow-hidden rounded-xl bg-sand sm:aspect-[3/4]"
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              placeholder="blur"
              sizes="(min-width: 72rem) 20rem, (min-width: 1024px) 29vw, 50vw"
              className="object-cover"
            />
          </li>
        ))}
      </ul>
    );
  }

  const [main, ...rest] = photos;
  if (!main) return null;

  // Two smaller photos share the row; three or more sit three to a row.
  const twoUp = rest.length === 2;

  return (
    <div className="space-y-2 sm:space-y-3">
      <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-sand">
        <Image
          src={main.src}
          alt={main.alt}
          fill
          placeholder="blur"
          sizes="(min-width: 72rem) 40rem, (min-width: 1024px) 58vw, 100vw"
          className="object-cover"
        />
      </div>
      {rest.length > 0 && (
        <ul
          className={`grid gap-2 sm:gap-3 ${twoUp ? "grid-cols-2" : "grid-cols-3"}`}
        >
          {rest.map((photo) => (
            <li
              key={photo.src.src}
              className="relative aspect-[3/2] overflow-hidden rounded-lg bg-sand"
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                placeholder="blur"
                sizes={
                  twoUp
                    ? "(min-width: 72rem) 20rem, (min-width: 1024px) 29vw, 50vw"
                    : "(min-width: 72rem) 13rem, (min-width: 1024px) 19vw, 33vw"
                }
                className="object-cover"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
