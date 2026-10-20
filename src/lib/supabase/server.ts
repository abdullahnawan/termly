import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Permission level: the signed-in student, on the server.
 *
 * Still the publishable key, so row-level security applies exactly as it does
 * in the browser. A server component is not a privilege escalation.
 *
 * `cookies()` is async-only as of Next 16, hence the await.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Writing cookies from a Server Component is not allowed. The
            // refresh in proxy.ts already keeps the session current, so this
            // is the expected no-op rather than an error worth surfacing.
          }
        },
      },
    },
  );
}

/**
 * The authenticated user, or null.
 *
 * Always getUser(), never getSession(). getSession() returns whatever the
 * cookie claims without verifying it against the auth server, and a cookie is
 * attacker-controlled — it must never be what gates access to data.
 */
export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
