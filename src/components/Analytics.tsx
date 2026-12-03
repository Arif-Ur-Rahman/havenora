import Script from "next/script";

import { gaId } from "@/lib/analytics";

/**
 * Loads the Google tag once the page is interactive. The tag itself is set
 * up in src/instrumentation-client.ts. Renders nothing until
 * NEXT_PUBLIC_GA_ID is set.
 */
export function Analytics() {
  if (!gaId) return null;

  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
      strategy="afterInteractive"
    />
  );
}
