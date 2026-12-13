import type { Metadata } from "next";

import { BookingBand } from "@/components/BookingBand";
import { PageHeader } from "@/components/PageHeader";
import { photos } from "@/content/photos";
import { property } from "@/content/property";
import { displayUrl, phoneUrl, whatsappUrl } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

const { email, whatsapp, facebook, instagram, manager } = property.contact;

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description: `Email or message ${property.name} on WhatsApp${manager ? `, call ${manager.name}` : ""}, or find us on Facebook and Instagram. Questions about the home in ${property.location.suburb} are welcome before you book.`,
  path: "/contact",
  photo: photos["kitchen-03"],
});

interface ChannelLink {
  href: string;
  label: string;
  external: boolean;
}

interface Channel {
  name: string;
  text: string;
  /** Empty until the owner supplies the details: the card says "Coming soon". */
  links: ChannelLink[];
}

/** One link, or none while the detail is still missing. */
function linkTo(
  href: string | null,
  label: string | null,
  external: boolean,
): ChannelLink[] {
  return href && label ? [{ href, label, external }] : [];
}

const channels: Channel[] = [
  {
    name: "Email",
    text: "For questions about the home before you book.",
    links: linkTo(email && `mailto:${email}`, email, false),
  },
  {
    name: "WhatsApp",
    text: "Send us a message about the home before you book.",
    links: linkTo(whatsapp && whatsappUrl(whatsapp), whatsapp, true),
  },
  ...(manager
    ? [
        {
          name: manager.name,
          text: `${manager.name} manages the home for us. Call them or visit their website.`,
          links: [
            {
              href: phoneUrl(manager.phone),
              label: manager.phone,
              external: false,
            },
            {
              href: manager.website,
              label: displayUrl(manager.website),
              external: true,
            },
          ],
        },
      ]
    : []),
  {
    name: "Facebook",
    text: "Photos, reels and news from Havenora.",
    links: linkTo(facebook, `${property.name} on Facebook`, true),
  },
  {
    name: "Instagram",
    text: "More photos of the home and the area.",
    links: linkTo(instagram, `${property.name} on Instagram`, true),
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Get in touch"
        intro={`Have a question about the home before you book? Send us an email or a WhatsApp message${manager ? `, or call ${manager.name}, who manage the home for us` : ""}. If you have already booked, please message us through the platform you booked with, so your booking details are on hand.`}
      />

      <section aria-label="Ways to contact us" className="page-container">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                {channel.links.length > 0 ? (
                  <ul className="space-y-1.5">
                    {channel.links.map((link) => (
                      <li key={link.href}>
                        <a
                          href={link.href}
                          {...(link.external && {
                            target: "_blank",
                            rel: "noopener noreferrer",
                          })}
                          className="font-semibold break-words text-timber hover:text-timber-dark"
                        >
                          {link.label}
                          {link.external && (
                            <span className="sr-only">
                              {" "}
                              (opens in a new tab)
                            </span>
                          )}
                        </a>
                      </li>
                    ))}
                  </ul>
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
