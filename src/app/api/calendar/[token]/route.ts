import { NextResponse } from "next/server";

import { buildIcsCalendar, type IcsAssessment } from "@/lib/calendar/ics";
import { one } from "@/lib/one";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Public .ics feed. Auth is the unguessable token in the URL, not a cookie.
 * Confirmed assessments with a due date only — never unconfirmed guesses.
 * (No `dynamic = "force-dynamic"` — incompatible with cacheComponents.)
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const raw = (await context.params).token;
  const token = raw.endsWith(".ics") ? raw.slice(0, -4) : raw;
  if (!token || token.length < 32) {
    return new NextResponse("Not found", { status: 404 });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("calendar_tokens")
    .select("user_id")
    .eq("token", token)
    .maybeSingle();

  if (!row) {
    return new NextResponse("Not found", { status: 404 });
  }

  const { data: assessments } = await admin
    .from("assessments")
    .select("id, name, due_at, has_due_time, weight_pct, courses(course_code)")
    .eq("user_id", row.user_id)
    .eq("confirmed", true)
    .not("due_at", "is", null);

  const events: IcsAssessment[] = [];
  for (const a of assessments ?? []) {
    if (!a.due_at) continue;
    const course = one(a.courses);
    events.push({
      id: a.id,
      name: a.name,
      dueAt: a.due_at,
      hasDueTime: a.has_due_time,
      weightPct: a.weight_pct,
      courseCode: course?.course_code ?? "Course",
    });
  }

  const body = buildIcsCalendar({ assessments: events });
  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "private, no-store",
      "content-disposition": 'attachment; filename="termly.ics"',
    },
  });
}
