import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  waitlistInputSchema,
  type WaitlistResponse,
} from "@/lib/validation/waitlist";

/** Postgres unique-violation. */
const UNIQUE_VIOLATION = "23505";

/**
 * Joins the waitlist.
 *
 * `waitlist` has RLS enabled with zero policies, so neither an anonymous nor a
 * signed-in client can touch it directly. This route is the only way in, which
 * is why it uses the service-role client.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Expected a JSON body." }, 400);
  }

  const parsed = waitlistInputSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." },
      400,
    );
  }

  const { email, source } = parsed.data;

  const admin = createAdminClient();
  const { error } = await admin.from("waitlist").insert({ email, source });

  if (error) {
    // Already signed up. Say so plainly rather than showing a failure: the
    // address is the user's own, so this reveals nothing they do not know.
    if (error.code === UNIQUE_VIOLATION) {
      return json({ ok: true, alreadyJoined: true });
    }
    // Anything else is ours, not theirs. Log it server-side and stay vague in
    // the response rather than echoing database detail to the browser.
    console.error("waitlist insert failed", {
      code: error.code,
      message: error.message,
    });
    return json({ ok: false, error: "Could not save that. Try again shortly." }, 500);
  }

  return json({ ok: true });
}

function json(body: WaitlistResponse, status = 200) {
  return NextResponse.json(body, { status });
}
