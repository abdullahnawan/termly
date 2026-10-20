import posthog from "posthog-js";

import { env } from "@/lib/env";

/**
 * Analytics, with the key optional.
 *
 * Without NEXT_PUBLIC_POSTHOG_KEY every function here is a no-op, so local
 * development and tests never send events and nothing has to be guarded at
 * the call site.
 *
 * Event names live in one place because these numbers end up on a resume:
 * a typo'd event name is a silently wrong metric, which is worse than none.
 */

export const EVENTS = {
  waitlistJoined: "waitlist_joined",
  signInStarted: "sign_in_started",
  signedIn: "signed_in",
  syllabusUploaded: "syllabus_uploaded",
  syllabusParsed: "syllabus_parsed",
  /** Fired per field the student corrected -- this is extraction accuracy. */
  assessmentEdited: "assessment_edited",
  assessmentsConfirmed: "assessments_confirmed",
  calendarFeedCopied: "calendar_feed_copied",
  checkSubmitted: "check_submitted",
  checkRated: "check_rated",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

let started = false;

export function initAnalytics() {
  if (started) return;
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) return;
  if (typeof window === "undefined") return;

  posthog.init(env.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: env.NEXT_PUBLIC_POSTHOG_HOST,
    // Pageviews are captured from the provider so client-side route changes
    // are counted too, which autocapture alone misses in the App Router.
    capture_pageview: false,
    person_profiles: "identified_only",
  });
  started = true;
}

export function capture(event: EventName, properties?: Record<string, unknown>) {
  if (!started) return;
  posthog.capture(event, properties);
}

export function capturePageview(path: string) {
  if (!started) return;
  posthog.capture("$pageview", { $current_url: path });
}

/** Called once a student signs in, so their prior anonymous events join up. */
export function identify(userId: string, traits?: Record<string, unknown>) {
  if (!started) return;
  posthog.identify(userId, traits);
}

export function resetAnalytics() {
  if (!started) return;
  posthog.reset();
}
