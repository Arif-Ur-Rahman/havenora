"use client";

import { useEffect, useState } from "react";

import { Loading, Notice } from "@/components/booking/Notice";
import { adminApi, messageOf } from "@/lib/booking/admin-api";
import { formatMoment, plural } from "@/lib/booking/dates";
import type { CalendarFeed } from "@/lib/booking/types";

import { Badge, Button, Field, inputClasses, Panel } from "./ui";

/**
 * Linking calendars with the booking platforms, in both directions, so a
 * stay booked in one place closes the dates everywhere.
 */
export function SyncPanel() {
  return (
    <div className="space-y-8">
      <Notice title="Why this matters">
        The home is listed in several places. Unless the calendars are linked, a
        guest could book here while another books the same nights on a platform.
        Link both directions below. Platforms refresh linked calendars every few
        hours, not instantly, so check the Calendar tab after any last-minute
        booking.
      </Notice>
      <ImportFeeds />
      <ExportAddress />
    </div>
  );
}

function ImportFeeds() {
  const [feeds, setFeeds] = useState<CalendarFeed[] | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "new" | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    adminApi
      .feeds()
      .then((result) => current && setFeeds(result))
      .catch((problem) => current && setError(messageOf(problem)));
    return () => {
      current = false;
    };
  }, [version]);

  async function run(id: number | "new", action: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await action();
    } catch (problem) {
      setError(messageOf(problem));
    }
    setBusy(null);
    setVersion((value) => value + 1);
  }

  function add(event: React.FormEvent) {
    event.preventDefault();
    run("new", async () => {
      const result = await adminApi.createFeed({ name, url });
      setName("");
      setUrl("");
      if (!result.ok) {
        // Linked, but the first read failed: the list shows why.
        setError(
          `The calendar was linked but could not be read: ${result.error}`,
        );
      }
    });
  }

  return (
    <Panel
      title="Calendars this site reads"
      intro="Each platform gives you a calendar address (often called “Export calendar” or “iCal link”) in its listing's availability settings. Add it here and nights booked there are closed here. They are read again every half hour."
    >
      <form
        onSubmit={add}
        className="grid items-end gap-4 sm:grid-cols-[1fr_3fr_auto]"
      >
        <Field
          label="Platform"
          required
          maxLength={80}
          placeholder="Airbnb"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Field
          label="Calendar address"
          type="url"
          required
          maxLength={1024}
          placeholder="https://…/calendar.ics"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <Button type="submit" variant="primary" disabled={busy !== null}>
          {busy === "new" ? "Linking…" : "Link calendar"}
        </Button>
      </form>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {!feeds && !error && (
        <div className="mt-6">
          <Loading label="Loading…" />
        </div>
      )}
      {feeds?.length === 0 && (
        <p className="mt-6 text-sm text-muted">
          No calendars linked yet. Until they are, bookings made on the
          platforms do not close dates on this site.
        </p>
      )}
      {feeds && feeds.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line text-sm">
          {feeds.map((feed) => (
            <li
              key={feed.id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {feed.name}
                  {feed.last_status === "ok" && (
                    <Badge tone="green">Linked</Badge>
                  )}
                  {feed.last_status === "error" && (
                    <Badge tone="red">Could not be read</Badge>
                  )}
                </p>
                <p className="mt-1 truncate text-xs text-muted">{feed.url}</p>
                <p className="mt-1 text-muted">
                  {feed.last_status === "error"
                    ? `${feed.last_error} The reservations from the last successful read are still closed.`
                    : `${plural(feed.event_count, "reservation")} ahead`}
                  {feed.last_synced_at &&
                    ` · checked ${formatMoment(feed.last_synced_at)}`}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  disabled={busy !== null}
                  onClick={() => run(feed.id, () => adminApi.syncFeed(feed.id))}
                >
                  {busy === feed.id ? "Reading…" : "Read now"}
                </Button>
                <Button
                  variant="danger"
                  disabled={busy !== null}
                  onClick={() =>
                    run(feed.id, () => adminApi.deleteFeed(feed.id))
                  }
                >
                  Unlink
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ExportAddress() {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [replacing, setReplacing] = useState(false);

  useEffect(() => {
    let current = true;
    adminApi
      .settings()
      .then((settings) => current && setAddress(settings.ical_export_url))
      .catch((problem) => current && setError(messageOf(problem)));
    return () => {
      current = false;
    };
  }, []);

  async function copy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Copying did not work. Select the address and copy it by hand.");
    }
  }

  async function replace() {
    setError(null);
    try {
      const settings = await adminApi.replaceExportAddress();
      setAddress(settings.ical_export_url);
      setReplacing(false);
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  return (
    <Panel
      title="Calendar the platforms read"
      intro="This address lists the nights booked on this site and the dates you have closed, with no guest names. Give it to each platform (often “Import calendar”), or to your property manager, so those nights are closed there too."
    >
      {error && (
        <Notice tone="error" className="mb-4">
          {error}
        </Notice>
      )}
      {!address && !error && <Loading label="Loading…" />}
      {address && (
        <>
          <label className="block text-sm font-medium">
            Calendar address
            <input
              readOnly
              value={address}
              onFocus={(event) => event.target.select()}
              className={`${inputClasses} font-mono text-sm`}
            />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={copy}>
              {copied ? "Copied" : "Copy address"}
            </Button>
            {!replacing ? (
              <Button onClick={() => setReplacing(true)}>
                Replace with a new address
              </Button>
            ) : (
              <>
                <Button variant="danger" onClick={replace}>
                  Yes, replace it
                </Button>
                <Button onClick={() => setReplacing(false)}>Keep it</Button>
                <span className="text-sm text-muted">
                  The current address will stop working: every platform using it
                  must be given the new one.
                </span>
              </>
            )}
          </div>
          <p className="mt-4 text-xs text-muted">
            Anyone with this address can see which nights are taken, so share it
            only with the platforms. Replace it if it gets out.
          </p>
        </>
      )}
    </Panel>
  );
}
