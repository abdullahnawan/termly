import { describe, expect, it } from "vitest";

import {
  sharedAssessmentsMatch,
  sharedAssessmentsSchema,
} from "@/lib/shared-syllabi";
import { parsedSyllabusSchema } from "@/lib/validation/parser";

const assessments = [
  {
    name: "Final Exam",
    type: "exam" as const,
    due_date: "2025-12-12",
    due_time: "11:30",
    weight_pct: 25,
    confidence: 1,
    source_quote: "Final Exam · 25% · Date: 2025-12-12",
  },
  {
    name: "Midterm",
    type: "midterm" as const,
    due_date: "2025-10-20",
    due_time: null,
    weight_pct: 30,
    confidence: 0.9,
    source_quote: "Midterm · 30% · Oct 20",
  },
];

describe("sharedAssessmentsSchema", () => {
  it("accepts a classmate-confirmed assessment list", () => {
    expect(sharedAssessmentsSchema.safeParse(assessments).success).toBe(true);
  });

  it("rejects an empty list", () => {
    expect(sharedAssessmentsSchema.safeParse([]).success).toBe(false);
  });
});

describe("shared import shape", () => {
  it("builds a valid parsed syllabus from shared assessments", () => {
    const built = parsedSyllabusSchema.safeParse({
      course_code: "CIS*1250",
      course_title: "Software Design I",
      term: "F26",
      assessments,
      grading_notes: null,
      model: "shared",
    });
    expect(built.success).toBe(true);
    if (built.success) {
      expect(built.data.model).toBe("shared");
      expect(built.data.assessments).toHaveLength(2);
    }
  });
});

describe("sharedAssessmentsMatch", () => {
  it("treats the same deadlines as a match even when quotes differ", () => {
    const other = assessments.map((row) => ({
      ...row,
      source_quote: "different quote",
      confidence: 0.5,
    }));
    expect(sharedAssessmentsMatch(assessments, other)).toBe(true);
  });

  it("detects a changed weight", () => {
    const other = assessments.map((row, index) =>
      index === 0 ? { ...row, weight_pct: 99 } : row,
    );
    expect(sharedAssessmentsMatch(assessments, other)).toBe(false);
  });
});
