import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  waitlistInputSchema,
  type WaitlistResponse,
} from "@/lib/validation/waitlist";

/** Postgres unique-violation. */
const UNIQUE_VIOLATION = "23505";

/**
 * The waitlist table has RLS on with no policies, so nothing can write to it
 * from the browser. This route is the only way in, hence the admin client.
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
    // Already on the list. It's their own address, so just tell them.
    if (error.code === UNIQUE_VIOLATION) {
      return json({ ok: true, alreadyJoined: true });
    }
    // Our problem, not theirs. Log the detail, don't send it to the browser.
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
