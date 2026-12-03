import Image from "next/image";

import type { Photo } from "@/content/types";

/**
 * A grid of photos with the first one shown large. Five photos fill it
 * exactly: one large and four small.
 */
export function PhotoMosaic({ photos }: { photos: Photo[] }) {
  return (
    <ul className="grid auto-rows-[9rem] grid-cols-2 gap-2 sm:auto-rows-[13rem] sm:gap-3 md:grid-cols-4 lg:auto-rows-[15rem]">
      {photos.map((photo, index) => {
        const large = index === 0;
        return (
          <li
            key={photo.src.src}
            className={`relative overflow-hidden rounded-xl bg-sand ${large ? "col-span-2 row-span-2" : ""}`}
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              placeholder="blur"
              sizes={
                large
                  ? "(min-width: 72rem) 36rem, (min-width: 768px) 50vw, 100vw"
                  : "(min-width: 72rem) 18rem, (min-width: 768px) 25vw, 50vw"
              }
              className="object-cover"
            />
          </li>
        );
      })}
    </ul>
  );
}
