import type { Metadata } from "next";

import { BookingBand } from "@/components/BookingBand";
import { PageHeader } from "@/components/PageHeader";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { directBooking } from "@/lib/booking/config";
import { whatsappUrl } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description: `Email or message ${property.name} on WhatsApp, or find us on Facebook and Instagram. Questions about the home in ${property.location.suburb} are welcome before you book.`,
  path: "/contact",
  photo: photos["kitchen-03"],
});

export default function ContactPage() {
  const { email, whatsapp, facebook, instagram } = property.contact;
  const channels = [
    {
      name: "Email",
      text: "For questions about the home before you book.",
      href: email ? `mailto:${email}` : null,
      label: email,
      external: false,
    },
    {
      name: "WhatsApp",
      text: "Send us a message about the home before you book.",
      href: whatsapp ? whatsappUrl(whatsapp) : null,
      label: whatsapp,
      external: true,
    },
    {
      name: "Facebook",
      text: "Photos, reels and news from Havenora.",
      href: facebook,
      label: `${property.name} on Facebook`,
      external: true,
    },
    {
      name: "Instagram",
      text: "More photos of the home and the area.",
      href: instagram,
      label: `${property.name} on Instagram`,
      external: true,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Get in touch"
        intro={
          directBooking
            ? "Have a question about the home before you book? Send us an email or a WhatsApp message. If you booked directly with us, reply to your confirmation email. If you booked on a platform, please message us through it, so your booking details are on hand."
            : "Have a question about the home before you book? Send us an email or a WhatsApp message. If you have already booked, please message us through the platform you booked with, so your booking details are on hand."
        }
      />

      <section aria-label="Ways to contact us" className="page-container">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {channels.map((channel) => (
            <li
              key={channel.name}
              className="flex flex-col rounded-2xl border border-line bg-white p-6"
            >
              <h2 className="font-serif text-2xl font-semibold">
                {channel.name}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {channel.text}
              </p>
              <div className="mt-auto pt-5">
                {channel.href && channel.label ? (
                  <a
                    href={channel.href}
                    {...(channel.external && {
                      target: "_blank",
                      rel: "noopener noreferrer",
                    })}
                    className="font-semibold break-words text-timber hover:text-timber-dark"
                  >
                    {channel.label}
                    {channel.external && (
                      <span className="sr-only"> (opens in a new tab)</span>
                    )}
                  </a>
                ) : (
                  <span className="text-sm text-muted italic">Coming soon</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <BookingBand />
    </>
  );
}
