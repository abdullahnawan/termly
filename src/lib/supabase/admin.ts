import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { env, serviceRoleKey } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Service-role client. This skips row-level security, so scope your own
 * queries by user id. Nothing else will do it for you.
 *
 * Only four things need it: waitlist inserts, the AI usage tables, publishing
 * to shared_syllabi, and the .ics feed (which authenticates on a URL token,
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
