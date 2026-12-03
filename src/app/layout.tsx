import type { Metadata } from "next";
import { Crimson_Pro, Inter } from "next/font/google";

import { Analytics } from "@/components/Analytics";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { StickyBookBar } from "@/components/StickyBookBar";
import { property } from "@/content/property";
import { allowIndexing, defaultTitle, siteUrl, titleTemplate } from "@/lib/seo";

import "./globals.css";

// Body text.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headings. To try another serif, such as Cormorant Garamond, swap it here.
const crimsonPro = Crimson_Pro({
  variable: "--font-crimson-pro",
  subsets: ["latin"],
});

const { location, guests, summary } = property;

// Each page adds its own description, canonical address and link preview
// with pageMetadata() from lib/seo.ts.
export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: defaultTitle, template: titleTemplate },
  description: summary,
  robots: allowIndexing ? undefined : { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-AU"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${crimsonPro.variable} antialiased`}
    >
      <body className="flex min-h-svh flex-col font-sans">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <Header />
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer />
        <StickyBookBar
          summary={`Sleeps ${guests} · ${location.suburb}, ${location.state}`}
        />
        <Analytics />
      </body>
    </html>
  );
}
