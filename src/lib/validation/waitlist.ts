import { z } from "zod";

/**
 * Waitlist signup input.
 *
 * All API input is validated before it reaches the database, the same rule the
 * AI output follows. The email is lowercased and trimmed here so the stored
 * value is canonical; waitlist.email is citext, so the uniqueness check is
 * case-insensitive either way, but normalising keeps what we store tidy.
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
