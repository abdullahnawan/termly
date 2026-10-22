import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Server-side client, still on the publishable key. Being on the server
 * doesn't get you extra access; RLS applies the same as in the browser.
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
            // Server Components can't set cookies. proxy.ts already refreshes
            // the session, so there's nothing to do here.
          }
        },
      },
    },
  );
}

/**
 * The signed-in user, or null.
 *
 * getUser() and not getSession(): getSession() just reads the cookie and
 * believes it. Cookies can be edited, so don't gate anything on one.
 */
export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
