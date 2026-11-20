import { describe, expect, it } from "vitest";

import { dailyCapMessage, decideLimit } from "@/lib/ai/limit-policy";

/**
 * The daily parse cap, without a database.
 *
 * Nothing here costs money any more — the parser runs on our own hardware —
 * but the cap is what stops one person's bulk upload starving the queue, so
 * the off-by-one at the boundary still matters.
 */

describe("decideLimit", () => {
  it("allows a parse when the student is under the cap", () => {
    const decision = decideLimit({ usedToday: 2, dailyCap: 5 });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) {
      expect(decision.remainingToday).toBe(3);
    }
  });

  it("allows the last parse of the day", () => {
    const decision = decideLimit({ usedToday: 4, dailyCap: 5 });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) {
      expect(decision.remainingToday).toBe(1);
    }
  });

  it("refuses once the cap is reached", () => {
    const decision = decideLimit({ usedToday: 5, dailyCap: 5 });
    expect(decision.allowed).toBe(false);
  });

  it("refuses when somehow already over the cap", () => {
    // A cap lowered mid-day shouldn't hand out a free parse.
    const decision = decideLimit({ usedToday: 9, dailyCap: 5 });
    expect(decision.allowed).toBe(false);
  });

  it("treats a cap of zero as the feature being off", () => {
    const decision = decideLimit({ usedToday: 0, dailyCap: 0 });
    expect(decision.allowed).toBe(false);
  });

  it("refuses a negative cap rather than allowing anything", () => {
    const decision = decideLimit({ usedToday: 0, dailyCap: -1 });
    expect(decision.allowed).toBe(false);
  });

  it("never reports negative remaining parses", () => {
    const decision = decideLimit({ usedToday: 0, dailyCap: 1 });
    if (decision.allowed) {
      expect(decision.remainingToday).toBeGreaterThanOrEqual(0);
    }
  });

  it("tells the student the number and when it resets", () => {
    const message = dailyCapMessage(5);
    expect(message).toContain("5");
    expect(message).toContain("midnight");
  });
});
