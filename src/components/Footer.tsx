import Link from "next/link";

import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { whatsappUrl } from "@/lib/format";

import { bookHref, navLinks, privacyHref } from "./navigation";
import { Wordmark } from "./Wordmark";

export function Footer() {
  const { location, contact, bookingPlatforms } = property;
  // Only the social links the owner has supplied.
  const socials = [
    { label: "Facebook", href: contact.facebook },
    { label: "Instagram", href: contact.instagram },
  ].flatMap(({ label, href }) => (href ? [{ label, href }] : []));
  const hasContact =
    Boolean(contact.email || contact.whatsapp) || socials.length > 0;

  return (
    // The bottom padding on phones keeps the footer clear of the booking bar.
    <footer className="bg-ink pb-20 text-canvas md:pb-0">
      <div className="page-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-canvas/75">
            {property.tagline}.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-canvas/75">
            {location.suburb}, {location.state} {location.postcode}
            <br />
            The exact address is shared after booking.
          </p>
        </div>

        <nav aria-label="Footer">
          <h2 className="eyebrow text-canvas/60">Explore</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/" className="hover:underline">
                Home
              </Link>
            </li>
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href={bookHref} className="hover:underline">
                Book your stay
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="eyebrow text-canvas/60">Book on</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {bookingPlatforms.map((platform) => (
              <li key={platform.id}>
                {platform.url ? (
                  <a
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-platform={platform.id}
                    className="hover:underline"
                  >
                    {platform.name}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="text-canvas/60">
                    {platform.name} (link coming soon)
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {hasContact && (
          <div>
            <h2 className="eyebrow text-canvas/60">Contact</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {contact.email && (
                <li>
                  <a
                    href={`mailto:${contact.email}`}
                    className="hover:underline"
                  >
                    {contact.email}
                  </a>
                </li>
              )}
              {contact.whatsapp && (
                <li>
                  <a
                    href={whatsappUrl(contact.whatsapp)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {contact.whatsapp} on WhatsApp
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              )}
              {socials.map((social) => (
                <li key={social.label}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {social.label}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="border-t border-white/10">
        <div className="page-container flex flex-col gap-2 py-6 text-xs text-canvas/60 sm:flex-row sm:justify-between">
          <p>
            © {property.name}
            <span aria-hidden="true" className="mx-2">
              ·
            </span>
            <Link href={privacyHref} className="hover:underline">
              Privacy
            </Link>
          </p>
          <p>
            {directBooking
              ? "Each booking platform sets its own prices and availability."
              : "Prices and availability are set by each booking platform."}
          </p>
        </div>
      </div>
    </footer>
  );
}
