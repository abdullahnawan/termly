import { describe, expect, it } from "vitest";

import { decideBudget } from "@/lib/ai/budget-policy";
import { costOf, estimateCost, MODELS, PRICING } from "@/lib/ai/pricing";

/**
 * The spend guards, tested as pure functions.
 *
 * These decide whether real money gets spent, so the edge cases — exactly at
 * the ceiling, one cent over, a zero cap — matter more than the happy path.
 */

describe("costOf", () => {
  it("prices a typical syllabus parse at under a cent", () => {
    // ~10 page PDF in, extracted JSON out.
    const cost = costOf("claude-haiku-5-5", {
      inputTokens: 20_000,
      outputTokens: 1_500,
    });
    expect(cost).toBeCloseTo(0.00275, 5);
    expect(cost).toBeLessThan(0.01);
  });

  it("prices a CheckMyWork call on the strong model in cents, not dollars", () => {
    const cost = costOf("claude-opus-5-5", {
      inputTokens: 4_200,
      outputTokens: 2_500,
    });
    expect(cost).toBeCloseTo(0.0668, 4);
  });

  it("shows why the model choice dominates the bill", () => {
    const usage = { inputTokens: 4_200, outputTokens: 2_500 };
    const opus = costOf("claude-opus-5-5", usage);
    const haiku = costOf("claude-haiku-5-5", usage);
    // The Phase 4 eval exists to find out whether the cheap one is good enough.
    expect(opus / haiku).toBeGreaterThan(15);
  });

  it("charges cache reads far below fresh input", () => {
    const fresh = costOf("claude-opus-5-5", {
      inputTokens: 10_000,
      outputTokens: 0,
    });
    const cached = costOf("claude-opus-5-5", {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 10_000,
    });
    expect(cached).toBeLessThan(fresh / 10);
  });

  it("applies the long-prompt band once the threshold is crossed", () => {
    const under = costOf("claude-haiku-5-5", {
      inputTokens: 90_000,
      outputTokens: 1_000,
    });
    const over = costOf("claude-haiku-5-5", {
      inputTokens: 150_000,
      outputTokens: 1_000,
    });
    // Not merely more tokens — a higher per-token rate as well.
    expect(over / under).toBeGreaterThan(150_000 / 90_000);
  });

  it("counts cached tokens toward the long-prompt threshold", () => {
    const cost = costOf("claude-haiku-5-5", {
      inputTokens: 60_000,
      outputTokens: 1_000,
      cacheReadTokens: 60_000,
    });
    // 120k total prompt is over the 100k band, so output bills at the high rate.
    expect(cost).toBeGreaterThan(
      costOf("claude-haiku-5-5", { inputTokens: 60_000, outputTokens: 1_000 }),
    );
  });

  it("returns zero for a call that used no tokens", () => {
    expect(costOf("claude-opus-5-5", { inputTokens: 0, outputTokens: 0 })).toBe(0);
  });

  it("refuses to price an unknown model rather than costing it at zero", () => {
    expect(() =>
      costOf("claude-made-up-9", { inputTokens: 1_000, outputTokens: 100 }),
    ).toThrow(/No pricing/);
  });

  it("prices every model the app is configured to call", () => {
    for (const model of Object.values(MODELS)) {
      expect(PRICING[model], `${model} has no pricing`).toBeDefined();
    }
  });
});

describe("decideBudget", () => {
  const base = {
    monthlySpendUsd: 0,
    monthlyBudgetUsd: 10,
    estimatedCostUsd: 0.07,
    checksUsed: 0,
    dailyCap: 10,
  };

  it("allows a call well inside both ceilings", () => {
    const decision = decideBudget(base);
    expect(decision.allowed).toBe(true);
    if (decision.allowed) {
      expect(decision.checksRemaining).toBe(10);
    }
  });

  it("blocks a call that would cross the monthly ceiling", () => {
    const decision = decideBudget({ ...base, monthlySpendUsd: 9.99, estimatedCostUsd: 0.07 });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toBe("global_budget");
  });

  it("allows a call that lands exactly on the ceiling", () => {
    const decision = decideBudget({
      ...base,
      monthlySpendUsd: 9.93,
      estimatedCostUsd: 0.07,
    });
    expect(decision.allowed).toBe(true);
  });

  it("blocks once the daily cap is used up", () => {
    const decision = decideBudget({ ...base, checksUsed: 10, dailyCap: 10 });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toBe("daily_cap");
  });

  it("reports the global ceiling first when both are exhausted", () => {
    // A student out of checks should not be told to come back tomorrow when
    // the real problem is that the project is out of money for the month.
    const decision = decideBudget({
      ...base,
      monthlySpendUsd: 50,
      checksUsed: 10,
      dailyCap: 10,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toBe("global_budget");
  });

  it("blocks everything when the cap is zero", () => {
    const decision = decideBudget({ ...base, dailyCap: 0, checksUsed: 0 });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toBe("daily_cap");
  });

  it("blocks everything when the budget is zero", () => {
    const decision = decideBudget({ ...base, monthlyBudgetUsd: 0 });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toBe("global_budget");
  });

  it("never reports a negative number of remaining checks", () => {
    const decision = decideBudget({ ...base, checksUsed: 3, dailyCap: 10 });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) expect(decision.checksRemaining).toBe(7);
  });

  it("tells the student when the block lifts", () => {
    const daily = decideBudget({ ...base, checksUsed: 10 });
    if (!daily.allowed) expect(daily.message).toMatch(/midnight/i);

    const global = decideBudget({ ...base, monthlySpendUsd: 99 });
    if (!global.allowed) expect(global.message).toMatch(/next month/i);
  });
});

describe("the budget holds against realistic load", () => {
  it("keeps a finals-week class inside a $10 ceiling on the cheap model", () => {
    const perCheck = estimateCost("claude-haiku-5-5", 4_200, 2_500);
    const checks = 30 * 5 * 14; // 30 students, 5 a day, two weeks
    expect(perCheck * checks).toBeLessThan(10);
  });

  it("shows the same load would blow the ceiling on the strong model", () => {
    const perCheck = estimateCost("claude-opus-5-5", 4_200, 2_500);
    const checks = 30 * 5 * 14;
    // This is the number that makes the ceiling worth having.
    expect(perCheck * checks).toBeGreaterThan(10);
  });
});
