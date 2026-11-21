import { describe, expect, it } from "vitest";

import { parsedSyllabusSchema } from "@/lib/validation/parser";

const valid = {
  course_code: "CIS*1250",
  course_title: "Software Design I",
  term: "F25",
  model: "rules-1",
  grading_notes: null,
  assessments: [
    {
      name: "Final Exam",
      type: "exam",
      due_date: "2025-12-12",
      due_time: "11:30",
      weight_pct: 25,
      confidence: 0.84,
      source_quote: "Final Exam · 25%",
    },
  ],
};

describe("parsedSyllabusSchema", () => {
  it("accepts a confirmed-shape parse", () => {
    expect(parsedSyllabusSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts a null date and a null weight", () => {
    const result = parsedSyllabusSchema.parse({
      ...valid,
      assessments: [
        {
          ...valid.assessments[0],
          due_date: null,
          due_time: null,
          weight_pct: null,
        },
      ],
    });
    expect(result.assessments[0].due_date).toBeNull();
  });

  it("rejects a vague date written out instead of null", () => {
    const parsed = parsedSyllabusSchema.safeParse({
      ...valid,
      assessments: [{ ...valid.assessments[0], due_date: "Week 7" }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a missing source quote", () => {
    const parsed = parsedSyllabusSchema.safeParse({
      ...valid,
      assessments: [{ ...valid.assessments[0], source_quote: "  " }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects an empty assessment list", () => {
    expect(
      parsedSyllabusSchema.safeParse({ ...valid, assessments: [] }).success,
    ).toBe(false);
  });

  it("rejects a type outside the list", () => {
    const parsed = parsedSyllabusSchema.safeParse({
      ...valid,
      assessments: [{ ...valid.assessments[0], type: "essay" }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a course code without the star", () => {
    expect(
      parsedSyllabusSchema.safeParse({ ...valid, course_code: "CIS1250" })
        .success,
    ).toBe(false);
  });
});
