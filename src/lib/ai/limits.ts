import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

import {
  dailyCapMessage,
  decideLimit,
  type LimitDecision,
} from "./limit-policy";

/**
 * How many syllabi one student can parse in a day.
 *
 * The parser runs on our own hardware, so a parse costs no money. It still
 * costs CPU and wall-clock time, and one person uploading five hundred PDFs
 * would make the queue useless for everyone else. Hence a count, not a budget.
 *
 * The cap itself lives on profiles.daily_ai_cap, so it can be raised for a
 * single beta tester without a deploy. The rule is in limit-policy.ts; this
 * file is the database side of it.
 */

type AiFeature = Database["public"]["Enums"]["ai_feature"];

export { dailyCapMessage, decideLimit, type LimitDecision };

/**
 * Takes one parse off today's allowance, or refuses.
 *
 * Spend it before the parse, not after: crash in between and the parse comes
 * free. Call releaseParse() if the parse fell over and did no real work.
 */
export async function reserveParse(userId: string): Promise<LimitDecision> {
  const admin = createAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("daily_ai_cap")
    .eq("id", userId)
    .single();

  if (profileError) {
    throw new Error(`could not read the parse cap: ${profileError.message}`);
  }

  const dailyCap = profile?.daily_ai_cap ?? 0;
  if (dailyCap <= 0) return decideLimit({ usedToday: 0, dailyCap });

  // Returns the new count, or -1 if they were already at the cap. The UPDATE
  // locks the row, so two uploads at once can't both take the last one.
  const { data: consumed, error: consumeError } = await admin.rpc(
    "consume_ai_check",
    { p_user_id: userId, p_cap: dailyCap },
  );
  if (consumeError) {
    throw new Error(`could not consume a parse: ${consumeError.message}`);
  }

  const count = Number(consumed);
  if (count < 0) return { allowed: false, message: dailyCapMessage(dailyCap) };

  return {
    allowed: true,
    usedToday: count,
    remainingToday: Math.max(dailyCap - count, 0),
  };
}

/** Give one back when the parse failed and did nothing. */
export async function releaseParse(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("refund_ai_check", { p_user_id: userId });
  if (error) {
    // Worst case they're down one parse for the day. Not worth failing on.
    console.error("could not refund a parse", { userId, error: error.message });
  }
}

/**
 * Log that a parse happened, and which model version did it.
 *
 * Append-only, and students can't write to it. The accuracy numbers come from
 * joining this to the corrections students make on the review screen, so a
 * parse that isn't recorded here is a parse we can't learn from.
 */
export async function recordParse(args: {
  userId: string;
  feature: AiFeature;
  /** Model version, e.g. "baseline-0.3" or "lineclf-2026-11-24". */
  model: string;
}): Promise<void> {
  const admin = createAdminClient();

  const { error } = await admin.from("ai_usage").insert({
    user_id: args.userId,
    feature: args.feature,
    model: args.model,
  });

  if (error) {
    // Don't fail someone's upload over bookkeeping, but shout about it.
    console.error("parse went unrecorded", {
      userId: args.userId,
      model: args.model,
      error: error.message,
    });
  }
}
