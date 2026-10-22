/**
 * The spending rules, with no database calls. Split out from budget.ts so
 * the bit that decides whether real money gets spent can be tested on its own.
 */

/** Used when AI_MONTHLY_BUDGET_USD isn't set. Low on purpose. */
export const DEFAULT_MONTHLY_BUDGET_USD = 10;

export function monthlyBudgetUsd(): number {
  const raw = process.env.AI_MONTHLY_BUDGET_USD;
  if (!raw) return DEFAULT_MONTHLY_BUDGET_USD;

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(
      `AI_MONTHLY_BUDGET_USD must be a non-negative number, got "${raw}".`,
    );
  }
  return parsed;
}

export type BudgetDecision =
  | { allowed: true; checksUsed: number; checksRemaining: number }
  | {
      allowed: false;
      reason: "global_budget" | "daily_cap";
      /** Shown to the student. Says what happened and when it lifts. */
      message: string;
    };

export function dailyCapMessage(dailyCap: number): string {
  return `You have used all ${dailyCap} of today's checks. They reset at midnight.`;
}

export const GLOBAL_BUDGET_MESSAGE =
  "Termly has reached its AI budget for this month. The feature is back at " +
  "the start of next month.";

/**
 * Whether a call can go ahead.
 *
 * Monthly limit is checked first on purpose. If both have run out, telling
 * someone to come back tomorrow is wrong, because tomorrow won't help.
 */
export function decideBudget(input: {
  monthlySpendUsd: number;
  monthlyBudgetUsd: number;
  /** Estimated cost of the call about to be made. */
  estimatedCostUsd: number;
  checksUsed: number;
  dailyCap: number;
}): BudgetDecision {
  const {
    monthlySpendUsd,
    monthlyBudgetUsd: budget,
    estimatedCostUsd,
    checksUsed,
    dailyCap,
  } = input;

  // Check where this call would land, not where we are now. Catching it
  // afterwards means the money is already gone.
  if (monthlySpendUsd + estimatedCostUsd > budget) {
    return {
      allowed: false,
      reason: "global_budget",
      message: GLOBAL_BUDGET_MESSAGE,
    };
  }

  if (checksUsed >= dailyCap) {
    return {
      allowed: false,
      reason: "daily_cap",
      message: dailyCapMessage(dailyCap),
    };
  }

  return {
    allowed: true,
    checksUsed,
    checksRemaining: Math.max(dailyCap - checksUsed, 0),
  };
}
