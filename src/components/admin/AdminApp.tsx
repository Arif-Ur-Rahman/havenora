"use client";

import { useEffect, useState } from "react";

import { Loading, Notice } from "@/components/booking/Notice";
import { adminApi, messageOf, signedOutEvent } from "@/lib/booking/admin-api";

import { BookingsPanel } from "./BookingsPanel";
import { CalendarPanel } from "./CalendarPanel";
import { PricesPanel } from "./PricesPanel";
import { SyncPanel } from "./SyncPanel";
import { Button, Field } from "./ui";

const tabs = [
  { id: "bookings", label: "Bookings", panel: BookingsPanel },
  { id: "calendar", label: "Calendar", panel: CalendarPanel },
  { id: "prices", label: "Prices and rules", panel: PricesPanel },
  { id: "sync", label: "Platform calendars", panel: SyncPanel },
] as const;

/** The owner's admin: sign in, then manage bookings, dates and prices. */
export function AdminApp() {
  const [email, setEmail] = useState<string | null | "checking">("checking");
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("bookings");

  useEffect(() => {
    adminApi
      .me()
      .then((admin) => setEmail(admin.email))
      .catch(() => setEmail(null));
    // Any call that finds the session has ended brings back the sign-in form.
    const signedOut = () => setEmail(null);
    window.addEventListener(signedOutEvent, signedOut);
    return () => window.removeEventListener(signedOutEvent, signedOut);
  }, []);

  if (email === "checking") return <Loading label="Loading…" />;
  if (email === null) return <SignIn onSignedIn={setEmail} />;

  const Current = tabs.find((item) => item.id === tab)!.panel;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={item.id === tab ? "page" : undefined}
              onClick={() => setTab(item.id)}
              className="rounded-full px-4 py-2 text-sm font-semibold text-ink/75 transition-colors hover:bg-sand aria-[current=page]:bg-ink aria-[current=page]:text-white"
            >
              {item.label}
            </button>
          ))}
        </nav>
        <p className="flex items-center gap-3 text-sm text-muted">
          {email}
          <Button
            onClick={async () => {
              await adminApi.logout().catch(() => undefined);
              setEmail(null);
            }}
          >
            Sign out
          </Button>
        </p>
      </div>
      <div className="mt-8">
        <Current />
      </div>
    </div>
  );
}

function SignIn({ onSignedIn }: { onSignedIn: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const admin = await adminApi.login(email, password);
      setPassword("");
      onSignedIn(admin.email);
    } catch (problem) {
      setError(messageOf(problem));
    }
    setWorking(false);
  }

  return (
    <form
      onSubmit={submit}
      className="max-w-sm rounded-2xl border border-line bg-white p-6"
    >
      <h2 className="font-serif text-2xl font-semibold">Sign in</h2>
      <div className="mt-5 space-y-4">
        <Field
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}
      <Button
        type="submit"
        variant="primary"
        disabled={working}
        className="mt-5 w-full"
      >
        {working ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
