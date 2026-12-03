import Link from "next/link";

import { property } from "@/content/property";

/**
 * Text wordmark, used until a logo is supplied. The name is written in normal
 * case and shown in capitals, so screen readers say the word, not the letters.
 */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`text-sm font-semibold tracking-[0.35em] uppercase ${className}`}
    >
      {property.name}
    </Link>
  );
}
