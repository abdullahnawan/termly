/**
 * The parse-limit rule, with no database calls. Split out from limits.ts so
 * it can be tested without pulling in the admin client, which is
 * server-only.
 */

export type LimitDecision =
  | { allowed: true; usedToday: number; remainingToday: number }
  /** `message` is shown to the student: what happened, and when it lifts. */
  | { allowed: false; message: string };

export function dailyCapMessage(dailyCap: number): string {
  return `You have used all ${dailyCap} of today's syllabus parses. They reset at midnight.`;
}

/**
 * Whether a student can parse another syllabus today.
 *
 * A cap of zero means the feature is off for them, which is how a missing
 * profile row should read too.
 */
export function decideLimit(input: {
  usedToday: number;
  dailyCap: number;
}): LimitDecision {
  const { usedToday, dailyCap } = input;

  if (dailyCap <= 0 || usedToday >= dailyCap) {
    return { allowed: false, message: dailyCapMessage(dailyCap) };
  }

  return {
    allowed: true,
    usedToday,
    remainingToday: Math.max(dailyCap - usedToday, 0),
  };
}
