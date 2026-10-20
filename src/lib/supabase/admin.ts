import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { env, serviceRoleKey } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Permission level: nobody. BYPASSES ROW-LEVEL SECURITY ENTIRELY.
 *
 * The `import "server-only"` above makes pulling this into a client component
 * a build error rather than a leaked secret.
 *
 * Every caller must scope its own query by user id, because the database will
 * not do it here. There are exactly four jobs this client exists for:
 *
 *   1. waitlist inserts        - the table is sealed (RLS on, zero policies)
 *   2. ai_usage / usage_daily  - read-only to students, so the cap holds
 *   3. shared_syllabi writes   - only after verifying the contributor
 *                                confirmed that syllabus themselves
 *   4. the .ics feed           - authenticated by URL token, not by cookie
 *
 * Anything else should use lib/supabase/server.ts and let RLS do the work.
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
