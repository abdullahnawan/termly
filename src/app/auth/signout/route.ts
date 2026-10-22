import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

// POST only. If this answered GET, a link prefetch or an <img> pointing here
// would sign people out without them doing anything.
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
