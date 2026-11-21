import { describe, expect, it } from "vitest";

import { diffAssessmentCorrections } from "@/lib/corrections";
import type { ParsedAssessment } from "@/lib/validation/parser";

const base: ParsedAssessment = {
  name: "Midterm",
  type: "midterm",
  due_date: "2025-10-20",
  due_time: null,
  weight_pct: 30,
  confidence: 0.9,
  source_quote: "Midterm · 30%",
};

describe("diffAssessmentCorrections", () => {
  it("returns nothing when the student kept every deadline", () => {
    expect(diffAssessmentCorrections([base], [{ ...base }])).toEqual([]);
  });

  it("records a changed due date as before/after", () => {
    const after = { ...base, due_date: "2025-10-21" };
    expect(diffAssessmentCorrections([base], [after])).toEqual([
      { before: base, after },
    ]);
  });

  it("records a removed assessment", () => {
    expect(diffAssessmentCorrections([base], [])).toEqual([
      { before: base, after: null },
    ]);
  });

  it("records an added assessment", () => {
    const extra: ParsedAssessment = {
      ...base,
      name: "Quiz 1",
      type: "quiz",
      weight_pct: 5,
    };
    expect(diffAssessmentCorrections([base], [base, extra])).toEqual([
      { before: null, after: extra },
    ]);
  });
});
