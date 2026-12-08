import type { Metadata } from "next";
import Link from "next/link";

import { BookingBand } from "@/components/BookingBand";
import { CheckIcon } from "@/components/CheckIcon";
import { FaqAccordion } from "@/components/FaqAccordion";
import { InfoList, type InfoItem } from "@/components/InfoList";
import { PageHeader } from "@/components/PageHeader";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "FAQ and house info",
  description: `Check-in and check-out, house rules, parking, Wi-Fi and cancellation at ${property.name} in ${property.location.suburb}, with answers to common questions.`,
  path: "/faq",
  photo: photos["living-04"],
});

/** A house rule, or a placeholder until the owner supplies it. */
function rule(term: string, value: string | null): InfoItem {
  return value
    ? { term, detail: value }
    : { term, detail: "To be confirmed", pending: true };
}

export default function FaqPage() {
  const { houseRules } = property;
  const faqs = property.faqs.map((faq) =>
    directBooking && faq.whenDirectBooking ? faq.whenDirectBooking : faq,
  );
  const rules = [
    rule("Check-in", houseRules.checkIn),
    rule("Check-out", houseRules.checkOut),
    rule("Guests", `Up to ${houseRules.maxGuests}`),
    rule("Pets", houseRules.pets),
    rule("Smoking", houseRules.smoking),
    rule("Parties and events", houseRules.parties),
  ];

  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title="FAQ and house info"
        intro="Check-in times, house rules and answers to the questions guests ask most."
      />

      <section aria-labelledby="rules-title" className="page-container">
        <h2
          id="rules-title"
          className="font-serif text-2xl font-semibold tracking-tight"
        >
          House rules
        </h2>
        <div className="mt-6">
          <InfoList items={rules} />
        </div>
        {houseRules.other.length > 0 && (
          <ul className="mt-8 space-y-2.5">
            {houseRules.other.map((item) => (
              <li key={item} className="flex gap-3">
                <CheckIcon className="mt-1 text-sage-dark" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="questions-title"
        className="page-container pt-16 sm:pt-24"
      >
        <h2
          id="questions-title"
          className="font-serif text-2xl font-semibold tracking-tight"
        >
          Questions and answers
        </h2>
        <div className="mt-6">
          <FaqAccordion faqs={faqs} />
        </div>
        <p className="mt-8 text-muted">
          Still have a question?{" "}
          <Link
            href="/contact"
            className="font-semibold text-timber hover:text-timber-dark"
          >
            Get in touch
          </Link>
          .
        </p>
      </section>

      <BookingBand />
    </>
  );
}
