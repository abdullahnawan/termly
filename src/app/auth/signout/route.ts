import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * POST only. A GET sign-out can be triggered by any image tag or link
 * prefetch pointing at this path, which logs people out by accident.
 */
export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await supabase.auth.signOut();
  }

  return NextResponse.redirect(new URL("/", new URL(request.url).origin), {
    status: 303, // turn the POST into a GET for the redirect
  });
}
