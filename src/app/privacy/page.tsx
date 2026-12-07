import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { privacyHref } from "@/components/navigation";
import { property } from "@/content/property";
import { formatList } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

/** Change this whenever the policy below changes. */
const lastUpdated = "7 December 2026";

export const metadata: Metadata = pageMetadata({
  title: "Privacy",
  description: `What the ${property.name} website collects when you visit, and why.`,
  path: privacyHref,
});

const link = "text-timber underline underline-offset-2 hover:text-timber-dark";

export default function PrivacyPage() {
  const { name, contact, bookingPlatforms } = property;
  const platforms = formatList(bookingPlatforms.map((p) => p.name));

  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title="Privacy"
        intro={`What the ${name} website collects when you visit, and why. Last updated ${lastUpdated}.`}
      />

      <div className="page-container pb-20 sm:pb-28">
        <div className="max-w-3xl space-y-12 text-lg leading-relaxed">
          <section aria-labelledby="no-forms">
            <h2 id="no-forms" className="font-serif text-2xl font-semibold">
              No forms or accounts
            </h2>
            <p className="mt-3 text-muted">
              This website has no booking form, enquiry form or guest accounts.
              It never asks for your name, contact details or payment details.
            </p>
          </section>

          <section aria-labelledby="analytics">
            <h2 id="analytics" className="font-serif text-2xl font-semibold">
              Analytics
            </h2>
            <p className="mt-3 text-muted">
              We use Google Analytics to understand how the site is used: which
              pages are viewed, roughly where visitors are (to the city or
              region), the device and browser used, how visitors found the site,
              and which booking platform links are selected. Google Analytics
              sets cookies to tell visits apart. It does not tell us who you
              are.
            </p>
            <p className="mt-3 text-muted">
              We use this information only to improve the site and to see which
              booking platforms guests prefer.
            </p>
          </section>

          <section aria-labelledby="platforms">
            <h2 id="platforms" className="font-serif text-2xl font-semibold">
              Booking platforms
            </h2>
            <p className="mt-3 text-muted">
              When you select a booking button you leave this site for{" "}
              {platforms}. The platform you choose handles your booking, payment
              and personal details under its own privacy policy.
            </p>
          </section>

          <section aria-labelledby="map">
            <h2 id="map" className="font-serif text-2xl font-semibold">
              Map
            </h2>
            <p className="mt-3 text-muted">
              The map on the Location page comes from OpenStreetMap. Loading it
              sends a request, including your IP address, to OpenStreetMap’s
              servers.
            </p>
          </section>

          <section aria-labelledby="messages">
            <h2 id="messages" className="font-serif text-2xl font-semibold">
              Email and WhatsApp
            </h2>
            <p className="mt-3 text-muted">
              If you email us or message us on WhatsApp, we use your contact
              details and message only to reply to you. WhatsApp handles
              messages sent through it under its own privacy policy.
            </p>
          </section>

          <section aria-labelledby="hosting">
            <h2 id="hosting" className="font-serif text-2xl font-semibold">
              Hosting
            </h2>
            <p className="mt-3 text-muted">
              Like most websites, our hosting provider records technical details
              such as IP addresses in its server logs, to keep the site secure
              and running.
            </p>
          </section>

          <section aria-labelledby="choices">
            <h2 id="choices" className="font-serif text-2xl font-semibold">
              Your choices
            </h2>
            <p className="mt-3 text-muted">
              You can block or delete cookies in your browser’s settings, or
              install Google’s{" "}
              <a
                href="https://tools.google.com/dlpage/gaoptout"
                target="_blank"
                rel="noopener noreferrer"
                className={link}
              >
                Google Analytics opt-out add-on
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              . The site works the same either way.
            </p>
          </section>

          <section aria-labelledby="questions">
            <h2 id="questions" className="font-serif text-2xl font-semibold">
              Questions
            </h2>
            <p className="mt-3 text-muted">
              For any question about this policy,{" "}
              {contact.email ? (
                <>
                  email us at{" "}
                  <a href={`mailto:${contact.email}`} className={link}>
                    {contact.email}
                  </a>
                </>
              ) : (
                <Link href="/contact" className={link}>
                  contact us
                </Link>
              )}
              .
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
