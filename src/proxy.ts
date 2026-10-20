import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next 16 renamed the `middleware` file convention to `proxy`, and the named
 * export with it. Unlike middleware, `proxy` runs on the nodejs runtime only
 * (edge is not supported here), which suits the Supabase auth refresh fine.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  /**
   * Without a matcher this runs on every request including static assets, and
   * an auth redirect would then block CSS, JS and images from loading. Exclude
   * Next's internals, the favicon and anything with a file extension.
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
