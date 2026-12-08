"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonClasses } from "./button";
import { bookHref } from "./navigation";

/** Pages where the bar would only be in the way: booking steps and the admin. */
const hiddenOn = [bookHref, "/booking", "/admin"];

/**
 * Booking bar fixed to the bottom of the screen on phones, so booking is
 * always one tap away. Hidden on wider screens, where the header button is
 * always in view, and on the Book page and the steps that follow it.
 */
export function StickyBookBar({ summary }: { summary: string }) {
  const pathname = usePathname();
  if (hiddenOn.some((path) => pathname.startsWith(path))) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur md:hidden">
      <div className="page-container flex items-center justify-between gap-4 py-3">
        <p className="text-sm text-muted">{summary}</p>
        <Link href={bookHref} className={buttonClasses("primary", "py-2.5")}>
          Book your stay
        </Link>
      </div>
    </div>
  );
}
