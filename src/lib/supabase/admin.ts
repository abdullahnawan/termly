import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { env, serviceRoleKey } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Service-role client. This skips row-level security, so scope your own
 * queries by user id. Nothing else will do it for you.
 *
 * Used for: waitlist inserts, AI usage tables, shared_syllabi publishes,
 * sealed google_tokens, calendar token resets, and the .ics feed (URL token,
 * not a cookie). For anything else use server.ts and let RLS do its job.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}
