"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { buttonClasses } from "./button";
import { bookHref, navLinks } from "./navigation";

const mobileLinks = [{ href: "/", label: "Home" }, ...navLinks];

/** Header links: a row on wide screens, a drop-down menu on phones. */
export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  // Close the phone menu with the Escape key.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <nav
        aria-label="Main"
        className="hidden items-center gap-6 md:flex lg:gap-8"
      >
        {navLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? "page" : undefined}
            className="text-sm font-medium text-ink/80 transition-colors hover:text-ink aria-[current=page]:text-timber"
          >
            {link.label}
          </Link>
        ))}
        <Link href={bookHref} className={buttonClasses("primary", "py-2.5")}>
          Book your stay
        </Link>
      </nav>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((value) => !value)}
        className="-mr-2 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium md:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          {open ? (
            <path d="M5 5l10 10M15 5L5 15" />
          ) : (
            <path d="M3 6h14M3 10h14M3 14h14" />
          )}
        </svg>
        {open ? "Close" : "Menu"}
      </button>

      <nav
        id="mobile-menu"
        aria-label="Main"
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-line bg-canvas shadow-sm md:hidden"
      >
        <ul className="page-container flex flex-col py-3">
          {mobileLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                onClick={close}
                aria-current={pathname === link.href ? "page" : undefined}
                className="block py-3 text-base font-medium aria-[current=page]:text-timber"
              >
                {link.label}
              </Link>
            </li>
          ))}
          <li className="pt-3 pb-2">
            <Link
              href={bookHref}
              onClick={close}
              className={buttonClasses("primary", "w-full")}
            >
              Book your stay
            </Link>
          </li>
        </ul>
      </nav>
    </>
  );
}
