import type { BookingPlatform } from "@/content/types";

import { buttonClasses } from "./button";

/**
 * Opens a booking platform's listing in a new tab. Every button says "Check
 * dates and prices": prices are never shown on this site.
 *
 * Until the owner supplies a platform's link, it shows a placeholder instead.
 */
export function BookingButton({
  platform,
  className = "",
}: {
  platform: BookingPlatform;
  className?: string;
}) {
  if (!platform.url) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full border border-dashed border-ink/25 px-6 py-3 text-sm font-medium text-muted ${className}`}
      >
        Link coming soon
      </span>
    );
  }

  return (
    <a
      href={platform.url}
      target="_blank"
      rel="noopener noreferrer"
      data-platform={platform.id}
      className={buttonClasses("primary", className)}
    >
      Check dates and prices
      <span className="sr-only"> on {platform.name} (opens in a new tab)</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
      >
        <path d="M7 13l6-6M8 7h5v5" />
      </svg>
    </a>
  );
}
