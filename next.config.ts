import type { NextConfig } from "next";

/**
 * Address of the booking API (backend/), for example
 * https://api.havenora.com.au. Setting it turns direct booking on: the site
 * shows the booking calendar, and passes every /api request on to the API so
 * the browser only ever talks to this site. Without it the site stays as it
 * was, with links to the booking platforms only.
 */
const bookingApiUrl = process.env.BOOKING_API_URL?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    // Read through directBooking in src/lib/booking/config.ts.
    NEXT_PUBLIC_DIRECT_BOOKING: bookingApiUrl ? "1" : "",
  },
  async rewrites() {
    if (!bookingApiUrl) return [];
    return [
      { source: "/api/:path*", destination: `${bookingApiUrl}/api/:path*` },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
