import { describe, expect, it } from "vitest";

import {
  currentAcademicTerm,
  currentTermCode,
  isOfferedTerm,
  shiftTerm,
  termChoices,
  termLabel,
  withCurrentTerm,
} from "@/lib/profile";
import { onboardingInputSchema } from "@/lib/validation/onboarding";

describe("terms", () => {
  it("treats November as fall of that year", () => {
    expect(currentTermCode(new Date(2026, 10, 19))).toBe("F26");
  });

  it("treats January as winter and May as summer", () => {
    expect(currentTermCode(new Date(2027, 0, 11))).toBe("W27");
    expect(currentTermCode(new Date(2026, 4, 1))).toBe("S26");
  });

  it("rolls fall into the next winter", () => {
    expect(shiftTerm("F26", 1)).toBe("W27");
    expect(shiftTerm("W26", -1)).toBe("F25");
  });

  it("offers the previous, current, and next term", () => {
    expect(termChoices(new Date(2026, 10, 19)).map((choice) => choice.code)).toEqual([
      "S26",
      "F26",
      "W27",
    ]);
    expect(termLabel("W27")).toBe("Winter 2027");
  });

  it("rejects a term outside that window", () => {
    const now = new Date(2026, 10, 19);
    expect(isOfferedTerm("F26", now)).toBe(true);
    expect(isOfferedTerm("F24", now)).toBe(false);
  });

  it("reads the last academic term and leaves work terms alone", () => {
    expect(currentAcademicTerm(["F25:A", "S26:WT", "W26:A"])).toBe("W26");
    expect(currentAcademicTerm(["S26:WT"])).toBeNull();
    expect(withCurrentTerm(["F25:A", "S26:WT"], "F26")).toEqual([
      "F25:A",
      "S26:WT",
      "F26:A",
    ]);
    expect(withCurrentTerm(["F26:A", "S26:WT"], "F26")).toEqual(["S26:WT", "F26:A"]);
  });
});

describe("onboardingInputSchema", () => {
  it("accepts Guelph and a term code", () => {
    const result = onboardingInputSchema.parse({ school: "guelph", term: "F26" });
    expect(result).toEqual({ school: "guelph", term: "F26" });
  });

  it("rejects a school that isn't open", () => {
    expect(onboardingInputSchema.safeParse({ school: "waterloo", term: "F26" }).success).toBe(
      false,
    );
  });

  it("rejects a term that isn't a code", () => {
    expect(onboardingInputSchema.safeParse({ school: "guelph", term: "Fall 2026" }).success).toBe(
      false,
    );
    expect(onboardingInputSchema.safeParse({ school: "guelph" }).success).toBe(false);
  });
});
