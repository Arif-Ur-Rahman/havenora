"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { gallery, photoAreas } from "@/content/photos";
import type { PhotoArea } from "@/content/types";

import { Lightbox } from "./Lightbox";

type Filter = PhotoArea | "all";

// An area with no photos gets no button.
const filters: { id: Filter; label: string; count: number }[] = [
  { id: "all", label: "All photos", count: gallery.length },
  ...photoAreas
    .map((area) => ({
      ...area,
      count: gallery.filter((photo) => photo.area === area.id).length,
    }))
    .filter((area) => area.count > 0),
];

/**
 * Every photo in a grid, with buttons to show one area at a time. Selecting
 * a photo opens it full screen.
 */
export function Gallery() {
  const [filter, setFilter] = useState<Filter>("all");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const thumbnails = useRef<(HTMLButtonElement | null)[]>([]);

  const photos =
    filter === "all"
      ? gallery
      : gallery.filter((photo) => photo.area === filter);

  // Return focus to the photo last shown, which may not be the one opened.
  function onClose() {
    if (openIndex !== null) thumbnails.current[openIndex]?.focus();
    setOpenIndex(null);
  }

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filter photos by area"
          className="flex flex-wrap gap-2"
        >
          {filters.map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm transition-colors hover:border-ink/30 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {label}
              <span className="text-xs tabular-nums opacity-70">{count}</span>
            </button>
          ))}
        </div>
        <p aria-live="polite" className="shrink-0 text-sm text-muted">
          {filter === "all"
            ? `${photos.length} photos`
            : `${photos.length} of ${gallery.length} photos`}
        </p>
      </div>

      <ul className="mt-8 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
        {photos.map((photo, index) => (
          <li key={photo.src.src}>
            <button
              ref={(element) => {
                thumbnails.current[index] = element;
              }}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpenIndex(index)}
              className="group relative block aspect-[3/2] w-full overflow-hidden rounded-xl bg-sand"
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                placeholder="blur"
                sizes="(min-width: 72rem) 22rem, (min-width: 1024px) 33vw, 50vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>

      <Lightbox
        photos={photos}
        index={openIndex}
        onIndexChange={setOpenIndex}
        onClose={onClose}
      />
    </>
  );
}
