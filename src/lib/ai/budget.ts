import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

import {
  dailyCapMessage,
  decideBudget,
  monthlyBudgetUsd,
  type BudgetDecision,
} from "./budget-policy";
import { costOf, type TokenUsage } from "./pricing";

/**
 * Nothing calls Claude without going through here first.
 *
 * Two limits. A monthly dollar cap across everyone, so a loop or a busy week
 * can't run up a bill. And a per-student daily count, so one person can't eat
 * the whole month on their own.
 *
 * The rules are in budget-policy.ts. This file is the database side of them.
 */

type AiFeature = Database["public"]["Enums"]["ai_feature"];

export { monthlyBudgetUsd, type BudgetDecision };

/** Current month-to-date AI spend in USD, across all users. */
export async function monthlySpendUsd(): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("ai_spend_this_month");
  if (error) throw new Error(`could not read AI spend: ${error.message}`);
  return Number(data ?? 0);
}

/**
 * Takes one check off a student's daily allowance if both limits allow it.
 *
 * Spend it here, before the API call. If we crashed between calling and
 * recording, the check would come free. Use releaseCheck() if the call fails
 * and costs nothing.
 */
export async function reserveCheck(args: {
  userId: string;
  estimatedCostUsd: number;
}): Promise<BudgetDecision> {
  const admin = createAdminClient();

  const [{ data: profile, error: profileError }, spend] = await Promise.all([
    admin.from("profiles").select("daily_ai_cap").eq("id", args.userId).single(),
    monthlySpendUsd(),
  ]);

  if (profileError) {
    throw new Error(`could not read the AI cap: ${profileError.message}`);
  }

  const dailyCap = profile?.daily_ai_cap ?? 0;

  // Monthly limit first. If we're out of money for the month, don't take a
  // check off someone for a call that was never going to happen.
  const globalOnly = decideBudget({
    monthlySpendUsd: spend,
    monthlyBudgetUsd: monthlyBudgetUsd(),
    estimatedCostUsd: args.estimatedCostUsd,
    checksUsed: 0,
    dailyCap,
  });
  if (!globalOnly.allowed) return globalOnly;

  // Returns the new count, or -1 if they were already at the cap.
  const { data: consumed, error: consumeError } = await admin.rpc(
    "consume_ai_check",
    { p_user_id: args.userId, p_cap: dailyCap },
  );
  if (consumeError) {
    throw new Error(`could not consume a check: ${consumeError.message}`);
  }

  const count = Number(consumed);
  if (count < 0) {
    return {
      allowed: false,
      reason: "daily_cap",
      message: dailyCapMessage(dailyCap),
    };
  }

  return {
    allowed: true,
    checksUsed: count,
    checksRemaining: Math.max(dailyCap - count, 0),
  };
}

/** Give a check back when the call failed and cost nothing. */
export async function releaseCheck(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("refund_ai_check", { p_user_id: userId });
  if (error) {
    // Worst case they're down one check for the day. Not worth failing on.
    console.error("could not refund an AI check", {
      userId,
      error: error.message,
    });
  }
}

/**
 * Log what a call cost. Append-only. The monthly limit and the cost-per-user
 * number both read this table, so anything that spent money has to land here,
 * even when the response itself was useless.
 */
export async function recordUsage(args: {
  userId: string;
  feature: AiFeature;
  model: string;
  usage: TokenUsage;
}): Promise<number> {
  const admin = createAdminClient();
  const cost = costOf(args.model, args.usage);

  const { error } = await admin.from("ai_usage").insert({
    user_id: args.userId,
    feature: args.feature,
    model: args.model,
    input_tokens: args.usage.inputTokens,
    output_tokens: args.usage.outputTokens,
    cost_usd: cost,
  });

  if (error) {
    // Don't fail someone's request over bookkeeping, but shout about it. A
    // call we didn't record is money the monthly limit can't see.
    console.error("AI usage went unrecorded", {
      userId: args.userId,
      feature: args.feature,
      model: args.model,
      cost,
      error: error.message,
    });
  }

  return cost;
}
