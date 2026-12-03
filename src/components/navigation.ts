/**
 * Pages in the header menu and footer, in display order. The Book page is
 * reached through the "Book your stay" buttons, and the Privacy page through
 * the footer.
 */
export const navLinks = [
  { href: "/the-home", label: "The Home" },
  { href: "/gallery", label: "Gallery" },
  { href: "/location", label: "Location" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export const bookHref = "/book";

export const privacyHref = "/privacy";

/** Every page on the site, for the sitemap. */
export const allPages = [
  "/",
  ...navLinks.map((link) => link.href),
  bookHref,
  privacyHref,
];
