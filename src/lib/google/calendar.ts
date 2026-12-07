import "server-only";

import { assessmentEventTitle } from "@/lib/calendar/title";
import {
  getGoogleAccessToken,
  getStoredCalendarId,
  setStoredCalendarId,
} from "@/lib/google/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const TORONTO = "America/Toronto";

type AssessmentRow = {
  id: string;
  name: string;
  due_at: string | null;
  has_due_time: boolean;
  weight_pct: number | null;
  google_event_id: string | null;
};

async function googleFetch(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(`${CALENDAR_API}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

async function ensureTermlyCalendar(
  userId: string,
  accessToken: string,
): Promise<string | null> {
  const existing = await getStoredCalendarId(userId);
  if (existing) {
    const probe = await googleFetch(accessToken, `/calendars/${encodeURIComponent(existing)}`);
    if (probe.ok) return existing;
  }

  const created = await googleFetch(accessToken, "/calendars", {
    method: "POST",
    body: JSON.stringify({
      summary: "Termly",
      description: "Deadlines confirmed in Termly",
      timeZone: TORONTO,
    }),
  });

  if (!created.ok) {
    console.error("create Termly calendar failed", await created.text());
    return null;
  }

  const json = (await created.json()) as { id?: string };
  if (!json.id) return null;
  await setStoredCalendarId(userId, json.id);
  return json.id;
}

function eventBody(args: {
  title: string;
  dueAt: string;
  hasDueTime: boolean;
}) {
  if (args.hasDueTime) {
    return {
      summary: args.title,
      start: { dateTime: args.dueAt, timeZone: TORONTO },
      end: { dateTime: args.dueAt, timeZone: TORONTO },
    };
  }
  const day = args.dueAt.slice(0, 10);
  return {
    summary: args.title,
    start: { date: day },
    end: { date: day },
  };
}

/**
 * Writes confirmed assessments for one course into the student's Termly
 * Google calendar. Missing Google auth is a no-op (ICS still works).
 */
export async function syncCourseToGoogle(args: {
  userId: string;
  courseId: string;
  courseCode: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const accessToken = await getGoogleAccessToken(args.userId);
  if (!accessToken) {
    return { ok: false, reason: "no_google_token" };
  }

  const calendarId = await ensureTermlyCalendar(args.userId, accessToken);
  if (!calendarId) {
    return { ok: false, reason: "no_calendar" };
  }

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("assessments")
    .select("id, name, due_at, has_due_time, weight_pct, google_event_id")
    .eq("course_id", args.courseId)
    .eq("user_id", args.userId)
    .eq("confirmed", true);

  if (error || !rows) {
    return { ok: false, reason: "load_failed" };
  }

  for (const row of rows as AssessmentRow[]) {
    if (!row.due_at) continue;

    const title = assessmentEventTitle({
      courseCode: args.courseCode,
      name: row.name,
      weightPct: row.weight_pct,
    });
    const body = eventBody({
      title,
      dueAt: row.due_at,
      hasDueTime: row.has_due_time,
    });

    if (row.google_event_id) {
      const updated = await googleFetch(
        accessToken,
        `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(row.google_event_id)}`,
        { method: "PUT", body: JSON.stringify(body) },
      );
      if (updated.ok) continue;
      // Event gone on Google's side — fall through and create.
    }

    const created = await googleFetch(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events`,
      { method: "POST", body: JSON.stringify(body) },
    );
    if (!created.ok) {
      console.error("create calendar event failed", await created.text());
      continue;
    }
    const json = (await created.json()) as { id?: string };
    if (json.id) {
      await admin
        .from("assessments")
        .update({ google_event_id: json.id })
        .eq("id", row.id)
        .eq("user_id", args.userId);
    }
  }

  return { ok: true };
}

/**
 * Removes Termly calendar events for a course. Call before deleting the
 * course (or its assessments) so Google doesn't keep orphans.
 */
export async function deleteCourseGoogleEvents(args: {
  userId: string;
  courseId: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const accessToken = await getGoogleAccessToken(args.userId);
  if (!accessToken) {
    return { ok: false, reason: "no_google_token" };
  }

  const calendarId = await getStoredCalendarId(args.userId);
  if (!calendarId) {
    return { ok: false, reason: "no_calendar" };
  }

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("assessments")
    .select("id, google_event_id")
    .eq("course_id", args.courseId)
    .eq("user_id", args.userId)
    .not("google_event_id", "is", null);

  if (error || !rows) {
    return { ok: false, reason: "load_failed" };
  }

  for (const row of rows) {
    const eventId = row.google_event_id;
    if (!eventId) continue;

    const deleted = await googleFetch(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE" },
    );
    // 404/410 = already gone — treat as success.
    if (!deleted.ok && deleted.status !== 404 && deleted.status !== 410) {
      console.error("delete calendar event failed", await deleted.text());
    }
  }

  return { ok: true };
}

/**
 * Deletes every Termly-written event, then the secondary "Termly" calendar
 * itself. Used by delete-my-data before the auth user is removed.
 */
export async function deleteTermlyCalendar(args: {
  userId: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const accessToken = await getGoogleAccessToken(args.userId);
  if (!accessToken) {
    return { ok: false, reason: "no_google_token" };
  }

  const calendarId = await getStoredCalendarId(args.userId);
  if (!calendarId) {
    return { ok: false, reason: "no_calendar" };
  }

  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("assessments")
    .select("google_event_id")
    .eq("user_id", args.userId)
    .not("google_event_id", "is", null);

  for (const row of rows ?? []) {
    const eventId = row.google_event_id;
    if (!eventId) continue;
    const deleted = await googleFetch(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE" },
    );
    if (!deleted.ok && deleted.status !== 404 && deleted.status !== 410) {
      console.error("delete calendar event failed", await deleted.text());
    }
  }

  const removed = await googleFetch(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}`,
    { method: "DELETE" },
  );
  if (!removed.ok && removed.status !== 404 && removed.status !== 410) {
    console.error("delete Termly calendar failed", await removed.text());
    return { ok: false, reason: "calendar_delete_failed" };
  }

  return { ok: true };
}
