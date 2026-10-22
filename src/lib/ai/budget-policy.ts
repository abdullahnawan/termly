/**
 * The spend-ceiling policy: what the rules are, with no I/O.
 *
 * Kept apart from budget.ts so the rules that decide whether real money is
 * spent are directly unit-testable, rather than reachable only through a
 * server-only module that needs a database to exercise.
 */

/** Default ceiling when AI_MONTHLY_BUDGET_USD is unset. Deliberately low. */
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
 * Whether a call may proceed.
 *
 * The global ceiling is evaluated first: a student who is also out of daily
 * checks should be told the project is out of budget, because coming back
 * tomorrow would not help them.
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

  // Compare the projected total, not the current one: a call that would cross
  // the ceiling must be refused before it is made, not noticed afterwards.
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
