import {
  assessmentTypeSchema,
  parsedAssessmentSchema,
  type ParsedAssessment,
  type ParsedSyllabus,
} from "@/lib/validation/parser";
import { z } from "zod";

/** Below this, the review screen paints the field as needing a look. */
export const LOW_CONFIDENCE = 0.85;

/** Weights that sum to within this of 100 are treated as balanced. */
export const WEIGHT_SUM_TOLERANCE = 5;

/** What the student is allowed to send back from the review form. */
export const reviewAssessmentSchema = parsedAssessmentSchema.extend({
  /** Confidence stays from the parse; the student doesn't edit it. */
  confidence: z.number().min(0).max(1),
  /** Confirm rejects weights the assessments table can't store. */
  weight_pct: z.number().min(0).max(100).nullable(),
});

export const reviewInputSchema = z.object({
  assessments: z.array(reviewAssessmentSchema).min(1),
  grading_notes: z.string().trim().max(500).nullable(),
});

export type ReviewAssessment = z.infer<typeof reviewAssessmentSchema>;

export function weightSum(assessments: { weight_pct: number | null }[]): number {
  return assessments.reduce((sum, row) => sum + (row.weight_pct ?? 0), 0);
}

export function weightsLookOff(assessments: { weight_pct: number | null }[]): boolean {
  const sum = weightSum(assessments);
  // No weights at all — nothing to flag.
  if (assessments.every((row) => row.weight_pct == null)) return false;
  return Math.abs(sum - 100) > WEIGHT_SUM_TOLERANCE;
}

export function isLowConfidence(confidence: number): boolean {
  return confidence < LOW_CONFIDENCE;
}

export const ASSESSMENT_TYPES = assessmentTypeSchema.options;

/** Turn parser JSON into rows ready for the editable table. */
export function assessmentsFromParsed(parsed: ParsedSyllabus): ReviewAssessment[] {
  return parsed.assessments.map((row) => ({
    ...row,
    // The DB (and confirm) only accept ≤100; the parser may flag an overage.
    weight_pct:
      row.weight_pct != null && row.weight_pct > 100 ? 100 : row.weight_pct,
  }));
}

/** Build a timestamptz + has_due_time pair for the assessments table. */
export function dueFields(row: Pick<ParsedAssessment, "due_date" | "due_time">): {
  due_at: string | null;
  has_due_time: boolean;
} {
  if (!row.due_date) return { due_at: null, has_due_time: false };
  if (row.due_time) {
    return {
      due_at: `${row.due_date}T${row.due_time}:00`,
      has_due_time: true,
    };
  }
  // All-day: store the calendar day at local-noon-ish UTC so the date doesn't
  // roll backwards for North American students.
  return {
    due_at: `${row.due_date}T12:00:00.000Z`,
    has_due_time: false,
  };
}
