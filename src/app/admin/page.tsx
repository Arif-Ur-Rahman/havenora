import type { Metadata } from "next";

import { AdminApp } from "@/components/admin/AdminApp";
import { Notice } from "@/components/booking/Notice";
import { PageHeader } from "@/components/PageHeader";
import { directBooking } from "@/lib/booking/config";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

/**
 * The owner's admin. This page is only a shell: everything it shows comes
 * from the booking API after sign-in, and the API checks the session on
 * every request.
 */
export default function AdminPage() {
  return (
    <>
      <PageHeader eyebrow="Owner" title="Bookings admin" />
      <section aria-label="Admin" className="page-container pb-20 sm:pb-28">
        {directBooking ? (
          <AdminApp />
        ) : (
          <Notice title="Direct booking is switched off">
            Set BOOKING_API_URL for the site to use the admin.
          </Notice>
        )}
      </section>
    </>
  );
}
