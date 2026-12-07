import posthog from "posthog-js";

import { env } from "@/lib/env";

/**
 * With no PostHog key everything here does nothing, so dev and tests don't
 * send events and call sites don't need to check.
 *
 * Event names are all in one object. A typo'd name doesn't error, it just
 * quietly gives you a wrong number, which is worse than no number.
 */

export const EVENTS = {
  waitlistJoined: "waitlist_joined",
  signInStarted: "sign_in_started",
  signedIn: "signed_in",
  onboardingCompleted: "onboarding_completed",
  syllabusUploaded: "syllabus_uploaded",
  syllabusParsed: "syllabus_parsed",
  /** One per field they had to fix. This is how we measure accuracy. */
  assessmentEdited: "assessment_edited",
  assessmentsConfirmed: "assessments_confirmed",
  calendarFeedCopied: "calendar_feed_copied",
  courseEdited: "course_edited",
  courseDeleted: "course_deleted",
  accountDeleteStarted: "account_delete_started",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

let started = false;

export function initAnalytics() {
  if (started) return;
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) return;
  if (typeof window === "undefined") return;

  posthog.init(env.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: env.NEXT_PUBLIC_POSTHOG_HOST,
    // We send pageviews ourselves. Autocapture misses App Router navigations.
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

/** Call on sign-in so their earlier anonymous events get stitched together. */
export function identify(userId: string, traits?: Record<string, unknown>) {
  if (!started) return;
  posthog.identify(userId, traits);
}

export function resetAnalytics() {
  if (!started) return;
  posthog.reset();
}
