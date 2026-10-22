import { z } from "zod";

/**
 * Checked once, at import. A missing variable should fail the build with
 * something readable, not turn into a confusing 401 from Supabase later.
 *
 * The NEXT_PUBLIC_ ones have to be written out as full property accesses
 * below. Next swaps them in at build time by matching the literal text, so
 * anything dynamic comes back undefined in the browser.
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url("must be the full https:// project URL"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  // Analytics is optional: absent key means every capture call is a no-op.
  NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
  NEXT_PUBLIC_POSTHOG_HOST: z.string().url().default("https://us.i.posthog.com"),
});

function readPublic() {
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY || undefined,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST || undefined,
  });

  if (!parsed.success) {
    throw new Error(
      "Invalid public environment. Copy .env.example to .env.local and fill it in.\n" +
        parsed.error.issues
          .map((i) => `  ${i.path.join(".")}: ${i.message}`)
          .join("\n"),
    );
  }
  return parsed.data;
}

export const env = readPublic();

/**
 * Behind a function rather than exported as a value, so it can't get captured
 * into a client bundle by accident. Throws loudly if it ever runs in a browser.
 */
export function serviceRoleKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("serviceRoleKey() was called in the browser.");
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Supabase -> Project settings -> API.",
    );
  }
  return key;
}

export function anthropicApiKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("anthropicApiKey() was called in the browser.");
  }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set.");
  return key;
}
