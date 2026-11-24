"use client";

import { useState } from "react";

import { EVENTS, capture } from "@/lib/analytics/posthog";
import { env } from "@/lib/env";
import { GOOGLE_CALENDAR_SCOPE } from "@/lib/google/scopes";
import { createClient } from "@/lib/supabase/client";

/**
 * Google sends people back to Supabase, which forwards to /auth/callback.
 * `next` tags along so someone who hit a signed-in page gets back to it.
 *
 * Calendar scope + offline access so the callback can seal a refresh token
 * and write a Termly-owned calendar later. `prompt=consent` is required the
 * first time or Google often omits the refresh token.
 */
export function GoogleSignInButton({ next }: { next?: string }) {
  const [state, setState] = useState<"idle" | "starting" | "failed">("idle");

  async function signIn() {
    setState("starting");
    capture(EVENTS.signInStarted);

    const callback = new URL("/auth/callback", env.NEXT_PUBLIC_SITE_URL);
    if (next) callback.searchParams.set("next", next);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callback.toString(),
        scopes: GOOGLE_CALENDAR_SCOPE,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });

    if (error) setState("failed");
  }

  return (
    <div>
      <button
        type="button"
        onClick={signIn}
        disabled={state === "starting"}
        className="flex w-full items-center justify-center gap-2.5 rounded-sm border border-rule bg-paper-raised px-4 py-3 font-display text-[0.9375rem] font-medium text-ink transition-colors hover:border-ink-faint disabled:opacity-60"
      >
        <GoogleMark />
        {state === "starting" ? "Opening Google…" : "Continue with Google"}
      </button>

      {state === "failed" && (
        <p role="alert" className="mt-2 text-[0.8125rem] text-load">
          Google sign-in could not start. Try again.
        </p>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.34A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.96H.96a9 9 0 0 0 0 8.1l3.01-2.34Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96L3.97 7.3C4.68 5.18 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}
