"use client";

import { useState, useTransition } from "react";

import { resetCalendarToken } from "@/app/dashboard/calendar-actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";

export function CalendarFeed({ feedUrl }: { feedUrl: string }) {
  const [url, setUrl] = useState(feedUrl);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      capture(EVENTS.calendarFeedCopied);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  function reset() {
    setError(null);
    startTransition(async () => {
      const result = await resetCalendarToken();
      if (result.error || !result.token) {
        setError(result.error ?? "Couldn't reset the feed link.");
        return;
      }
      const next = url.replace(/\/[^/]+$/, `/${result.token}.ics`);
      setUrl(next);
      setCopied(false);
    });
  }

  return (
    <section className="mt-10 border-t border-rule pt-6">
      <h2 className="font-display text-[1.125rem] font-medium text-ink">
        Calendar feed
      </h2>
      <p className="mt-0.5 max-w-[52ch] text-[0.875rem] text-ink-soft">
        Subscribe in Outlook, Apple Calendar, or Google while OAuth review is
        pending. Confirmed deadlines only.
      </p>

      <p className="mt-4 break-all font-mono text-[0.75rem] leading-relaxed text-ink-faint">
        {url}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="rounded-sm bg-ink px-3.5 py-2 font-display text-[0.875rem] font-medium text-paper transition-colors hover:bg-ink-soft"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={pending}
          className="rounded-sm border border-rule bg-paper-raised px-3.5 py-2 font-display text-[0.875rem] font-medium text-ink transition-colors hover:border-ink-faint disabled:opacity-60"
        >
          {pending ? "Resetting…" : "Reset link"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-[0.8125rem] text-load">
          {error}
        </p>
      )}
    </section>
  );
}
