import { config } from "dotenv";

// Vitest does not load Next's .env files, so the RLS suite would otherwise see
// no Supabase credentials and skip itself even when they are present.
config({ path: ".env.local", quiet: true });
