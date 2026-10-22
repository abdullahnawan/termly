import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

// Next 16 renamed middleware.ts to proxy.ts, export and all. It's Node-only
// now, no edge runtime, which is fine for what we do here.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // No matcher means this runs on static files too, and then the auth
  // redirect stops your CSS and images loading. Skip Next's internals and
  // anything with a file extension.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
