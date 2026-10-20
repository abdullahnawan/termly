"use client";

import { useId, useState } from "react";

import { EVENTS, capture } from "@/lib/analytics/posthog";
import { waitlistResponseSchema } from "@/lib/validation/waitlist";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "joined"; already: boolean }
  | { kind: "failed"; message: string };

export function WaitlistForm({ source }: { source?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const inputId = useId();
  const messageId = useId();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    setState({ kind: "sending" });

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });

      // The route's shape is validated on the way in and on the way out.
      const body = waitlistResponseSchema.safeParse(await response.json());

      if (!body.success) {
        setState({ kind: "failed", message: "Something went wrong. Try again." });
        return;
      }

      if (!body.data.ok) {
        setState({
          kind: "failed",
          message: body.data.error ?? "Something went wrong. Try again.",
        });
        return;
      }

      capture(EVENTS.waitlistJoined, { source, already: body.data.alreadyJoined });
      setState({ kind: "joined", already: Boolean(body.data.alreadyJoined) });
      setEmail("");
    } catch {
      setState({
        kind: "failed",
        message: "No connection. Check your network and try again.",
      });
    }
  }

  if (state.kind === "joined") {
    return (
      <p
        className="max-w-[34rem] border-l-2 border-cool bg-cool-wash/50 px-3 py-2.5 text-[0.9375rem] text-ink"
        role="status"
      >
        {state.already
          ? "You were already on the list. We will email you when Syllabus Sync opens."
          : "You are on the list. We will email you when Syllabus Sync opens."}
      </p>
    );
  }

  const failed = state.kind === "failed";

  return (
    <form onSubmit={onSubmit} className="max-w-[34rem]" noValidate>
      <label htmlFor={inputId} className="sr-only">
        Email address
      </label>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@uoguelph.ca"
          aria-invalid={failed}
          aria-describedby={failed ? messageId : undefined}
          className={`min-w-0 flex-1 rounded-sm border bg-paper-raised px-3 py-2.5 text-[0.9375rem] text-ink placeholder:text-ink-faint ${
            failed ? "border-load" : "border-rule"
          }`}
        />
        <button
          type="submit"
          disabled={state.kind === "sending"}
          className="shrink-0 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
        >
          {state.kind === "sending" ? "Adding you…" : "Join the waitlist"}
        </button>
      </div>

      {failed && (
        <p id={messageId} role="alert" className="mt-2 text-[0.8125rem] text-load">
          {state.message}
        </p>
      )}
    </form>
  );
}
