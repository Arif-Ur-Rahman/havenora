/**
 * Google Analytics 4. Set NEXT_PUBLIC_GA_ID (for example G-ABC123XYZ) in the
 * production environment to turn it on. Without it no analytics code loads
 * and nothing is recorded.
 */
const id = process.env.NEXT_PUBLIC_GA_ID;
export const gaId = id && /^G-[A-Z0-9]+$/.test(id) ? id : null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Sets up the Google tag queue. Calls made before the Google script arrives
 * wait in the queue and are sent once it loads.
 */
export function startAnalytics(measurementId: string) {
  const dataLayer = (window.dataLayer ??= []);
  window.gtag = function gtag() {
    // The Google tag only accepts the `arguments` object, not an array.
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId);
}

/**
 * Sends a `booking_click` event, with the platform, whenever a booking link
 * is followed. Any link with a data-platform attribute counts, wherever it is
 * on the page, so the links themselves need no client code.
 */
export function trackBookingClicks() {
  function onClick(event: MouseEvent) {
    // A middle click opens the link in a new tab; other buttons do not.
    if (event.type === "auxclick" && event.button !== 1) return;
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>("a[data-platform]")
        : null;
    if (!link?.dataset.platform) return;

    window.gtag?.("event", "booking_click", {
      booking_platform: link.dataset.platform,
      link_url: link.href,
    });
  }

  document.addEventListener("click", onClick);
  document.addEventListener("auxclick", onClick);
}
