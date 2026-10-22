import { config } from "dotenv";

// Vitest doesn't pick up Next's .env files, so without this the RLS tests
// skip themselves even when the keys are sitting right there.
config({ path: ".env.local", quiet: true });
