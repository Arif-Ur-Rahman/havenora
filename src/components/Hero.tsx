import Image from "next/image";
import Link from "next/link";

import { heroPhoto } from "@/content/photos";
import { property } from "@/content/property";

import { buttonClasses } from "./button";
import { bookHref } from "./navigation";

/** Full-width photo with the headline and main actions, on the Home page. */
export function Hero() {
  const { location } = property;

  return (
    <section
      aria-labelledby="hero-title"
      // Fills the screen below the header. On phones it also leaves room
      // for the booking bar.
      className="relative isolate flex h-[calc(100svh-8.5rem)] max-h-[54rem] min-h-[32rem] items-end overflow-hidden bg-ink md:h-[calc(100svh-4rem)]"
    >
      <Image
        src={heroPhoto.src}
        alt={heroPhoto.alt}
        fill
        preload
        placeholder="blur"
        // On portrait screens the landscape photo is cropped to fill the
        // height, so it is drawn about twice as wide as the screen.
        sizes="(orientation: portrait) 200vw, 100vw"
        className="-z-10 object-cover"
      />
      {/* Darkens the lower part of the photo so the text stays readable. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink/90 via-ink/45 to-ink/0" />

      <div className="page-container pt-24 pb-12 sm:pb-16 lg:pb-20">
        <p className="eyebrow text-white/85">
          {property.name} · {location.suburb}, {location.state}
        </p>
        <h1
          id="hero-title"
          className="mt-4 max-w-3xl font-serif text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-white sm:text-5xl lg:text-6xl"
        >
          {property.tagline}
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">
          {property.summary}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={bookHref} className={buttonClasses("primary")}>
            Book your stay
          </Link>
          <Link href="/the-home" className={buttonClasses("light")}>
            Explore the home
          </Link>
        </div>
      </div>
    </section>
  );
}
