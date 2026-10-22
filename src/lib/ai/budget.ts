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
 * Spend guards. Nothing may call the Claude API without passing through here.
 *
 * Two independent ceilings:
 *
 *   GLOBAL   a monthly USD cap across every user, so a bug, a loop or an
 *            enthusiastic class cannot produce a bill nobody agreed to.
 *   PER-USER a daily check count from profiles.daily_ai_cap, so one student
 *            cannot consume the global budget by themselves.
 *
 * The rules live in budget-policy.ts; this module is the I/O around them.
 * Both tables are select-only to clients, so a student sees their numbers and
 * changes none of them.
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
 * Reserve one check for a user, if both ceilings allow it.
 *
 * The daily check is consumed here, BEFORE the API call — a crash between the
 * call and the recording would otherwise hand out a free check. Call
 * `releaseCheck` when the call fails and costs nothing.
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

  // Check the global ceiling before consuming anything, so a blocked month
  // does not silently burn the student's daily allowance.
  const globalOnly = decideBudget({
    monthlySpendUsd: spend,
    monthlyBudgetUsd: monthlyBudgetUsd(),
    estimatedCostUsd: args.estimatedCostUsd,
    checksUsed: 0,
    dailyCap,
  });
  if (!globalOnly.allowed) return globalOnly;

  // Atomic: returns the new count, or -1 when the cap was already reached.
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

/** Hand a reserved check back after a failed call that cost nothing. */
export async function releaseCheck(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("refund_ai_check", { p_user_id: userId });
  if (error) {
    // Not fatal: the student loses one check from their daily allowance.
    console.error("could not refund an AI check", {
      userId,
      error: error.message,
    });
  }
}

/**
 * Record what a call actually cost. Append-only; this table is the source for
 * the AI-cost-per-user metric and for the ceiling above, so every call that
 * spends money must land here even when the response was unusable.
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
    // Never fail the student's request because bookkeeping failed, but make
    // the gap loud: an unrecorded call is money the ceiling cannot see.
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
