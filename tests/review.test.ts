import { describe, expect, it } from "vitest";

import {
  confidenceFromParse,
  dueFields,
  isLowConfidence,
  reviewInputSchema,
  weightSum,
  weightsLookOff,
} from "@/lib/review";

describe("review weight helpers", () => {
  it("sums weights and ignores nulls", () => {
    expect(
      weightSum([
        { weight_pct: 40 },
        { weight_pct: null },
        { weight_pct: 60 },
      ]),
    ).toBe(100);
  });

  it("flags a sum far from 100", () => {
    expect(weightsLookOff([{ weight_pct: 20 }, { weight_pct: 20 }])).toBe(true);
    expect(weightsLookOff([{ weight_pct: 50 }, { weight_pct: 50 }])).toBe(false);
  });

  it("does not flag when every weight is blank", () => {
    expect(weightsLookOff([{ weight_pct: null }, { weight_pct: null }])).toBe(
      false,
    );
  });
});

describe("review confidence", () => {
  it("treats values under 0.85 as low", () => {
    expect(isLowConfidence(0.84)).toBe(true);
    expect(isLowConfidence(0.85)).toBe(false);
  });
});

describe("dueFields", () => {
  it("builds a timed due_at in America/Toronto", () => {
    const result = dueFields({ due_date: "2025-12-12", due_time: "11:30" });
    expect(result.has_due_time).toBe(true);
    // December is EST (UTC-5) in Toronto.
    expect(result.due_at).toBe("2025-12-12T11:30:00-05:00");
  });

  it("stores all-day dates without a time", () => {
    expect(dueFields({ due_date: "2025-12-12", due_time: null })).toEqual({
      due_at: "2025-12-12T12:00:00.000Z",
      has_due_time: false,
    });
  });

  it("leaves vague dates null", () => {
    expect(dueFields({ due_date: null, due_time: null })).toEqual({
      due_at: null,
      has_due_time: false,
    });
  });
});

describe("confidenceFromParse", () => {
  it("keeps the parser confidence when the client tampers", () => {
    const original = [
      {
        name: "Final",
        type: "exam" as const,
        due_date: null,
        due_time: null,
        weight_pct: 40,
        confidence: 0.91,
        source_quote: "Final · 40%",
      },
    ];
    expect(
      confidenceFromParse(original, {
        ...original[0]!,
        confidence: 0.1,
      }),
    ).toBe(0.91);
  });
});

describe("reviewInputSchema", () => {
  it("accepts an edited assessment list", () => {
    const result = reviewInputSchema.safeParse({
      grading_notes: null,
      assessments: [
        {
          name: "Final",
          type: "exam",
          due_date: "2025-12-12",
          due_time: null,
          weight_pct: 40,
          confidence: 0.9,
          source_quote: "Final · 40%",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a weight over 100", () => {
    const result = reviewInputSchema.safeParse({
      grading_notes: null,
      assessments: [
        {
          name: "Final",
          type: "exam",
          due_date: null,
          due_time: null,
          weight_pct: 120,
          confidence: 0.9,
          source_quote: "Final · 120%",
        },
      ],
    });
    expect(result.success).toBe(false);
  });
});
