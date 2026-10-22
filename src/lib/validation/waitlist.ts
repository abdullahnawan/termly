import { z } from "zod";

/**
 * Lowercased and trimmed before it's stored. The column is citext so the
 * uniqueness check doesn't care either way, but it keeps the data tidy.
 */
export const waitlistInputSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Enter your email address.")
    // 254 is the practical maximum length of an email address (RFC 5321).
    .max(254, "That email address is too long.")
    .pipe(z.email("That does not look like an email address.")),

  /** Which part of the site the signup came from, for attribution. */
  source: z.string().trim().max(64).optional(),
});

export type WaitlistInput = z.infer<typeof waitlistInputSchema>;

export const waitlistResponseSchema = z.object({
  ok: z.boolean(),
  /** True when the address was already on the list. Not an error. */
  alreadyJoined: z.boolean().optional(),
  error: z.string().optional(),
});

export type WaitlistResponse = z.infer<typeof waitlistResponseSchema>;
