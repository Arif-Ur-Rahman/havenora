"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef } from "react";

import type { Photo } from "@/content/types";

/** How far a finger must travel sideways, in pixels, to change photo. */
const SWIPE_DISTANCE = 50;

const roundButton =
  "inline-flex size-11 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60";

/**
 * Full-screen photo viewer, built on a modal <dialog> so the browser handles
 * focus, the Escape key and the Android back gesture.
 *
 * Keys: left and right arrows change photo, Home and End jump to the first
 * and last, Escape closes. On touch screens, swipe left or right.
 */
export function Lightbox({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: Photo[];
  /** The photo on show, or `null` when the viewer is closed. */
  index: number | null;
  onIndexChange: (index: number) => void;
  /** Called after the viewer closes, however it was closed. */
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const open = index !== null;
  const count = photos.length;
  const photo = index === null ? undefined : photos[index];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Fetch the photos either side, so the next one is ready when it is needed.
  useEffect(() => {
    if (index === null || count < 2) return;
    for (const offset of [1, -1]) {
      const neighbour = photos[(index + offset + count) % count];
      if (!neighbour) continue;
      const { props } = getImageProps({
        src: neighbour.src,
        alt: "",
        fill: true,
        sizes: "100vw",
      });
      const image = new window.Image();
      image.sizes = props.sizes ?? "";
      image.srcset = props.srcSet ?? "";
      image.src = props.src;
    }
  }, [index, count, photos]);

  function show(offset: number) {
    if (index === null) return;
    onIndexChange((index + offset + count) % count);
  }

  function close() {
    dialogRef.current?.close();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const actions: Record<string, () => void> = {
      ArrowRight: () => show(1),
      ArrowLeft: () => show(-1),
      Home: () => onIndexChange(0),
      End: () => onIndexChange(count - 1),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  function onTouchStart(event: React.TouchEvent) {
    const touch = event.touches[0];
    // A second finger means a pinch, not a swipe.
    swipeStart.current =
      event.touches.length === 1 && touch
        ? { x: touch.clientX, y: touch.clientY }
        : null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = swipeStart.current;
    const touch = event.changedTouches[0];
    swipeStart.current = null;
    // While zoomed in, a sideways drag moves around the photo instead.
    const zoomed = (window.visualViewport?.scale ?? 1) > 1;
    if (!start || !touch || zoomed) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy)) return;
    show(dx < 0 ? 1 : -1);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Photo viewer"
      onClose={onClose}
      onKeyDown={onKeyDown}
      // White focus rings: the usual timber is too faint on the dark viewer.
      className="m-0 size-full max-h-none max-w-none overscroll-contain bg-ink p-0 text-white backdrop:bg-ink [&_:focus-visible]:outline-white"
    >
      {photo && index !== null && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p
              aria-hidden="true"
              className="text-sm text-white/80 tabular-nums"
            >
              {index + 1} / {count}
            </p>
            <button
              type="button"
              autoFocus
              onClick={close}
              className="-mr-2 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium hover:bg-white/10"
            >
              Close
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>

          <div
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            className="relative min-h-0 flex-1"
          >
            <div className="absolute inset-0 sm:inset-x-20">
              <Image
                key={photo.src.src}
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="100vw"
                placeholder="blur"
                // Set here rather than as a class so the blurred placeholder
                // is fitted the same way as the photo.
                style={{ objectFit: "contain" }}
              />
            </div>

            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => show(-1)}
                  className={`${roundButton} absolute top-1/2 left-2 -translate-y-1/2 sm:left-4`}
                >
                  <span className="sr-only">Previous photo</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 5l-5 5 5 5" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => show(1)}
                  className={`${roundButton} absolute top-1/2 right-2 -translate-y-1/2 sm:right-4`}
                >
                  <span className="sr-only">Next photo</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M8 5l5 5-5 5" />
                  </svg>
                </button>
              </>
            )}
          </div>

          <p
            aria-live="polite"
            className="mx-auto max-w-2xl px-4 py-4 text-center text-sm leading-relaxed text-white/85 sm:py-5"
          >
            <span className="sr-only">
              Photo {index + 1} of {count}:{" "}
            </span>
            {photo.alt}
          </p>
        </div>
      )}
    </dialog>
  );
}
