import { z } from "zod";

/**
 * What the parser is allowed to return. Checked before a row is written.
 * A date is either a real calendar day or null. A vague one ("Week 7",
 * "TBA") has to come through as null; the schema has no place to put a guess.
 */
export const assessmentTypeSchema = z.enum([
  "exam",
  "midterm",
  "quiz",
  "assignment",
  "lab",
  "project",
  "participation",
  "other",
]);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");
const clockTime = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM.");

export const parsedAssessmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(200, "Assessment name is too long (max 200 characters)."),
  type: assessmentTypeSchema,
  due_date: isoDate.nullable(),
  due_time: clockTime.nullable(),
  /** Null when the outline never states a weight. Over 100 is allowed; the review screen flags it. */
  weight_pct: z.number().min(0).max(1000).nullable(),
  confidence: z.number().min(0).max(1),
  source_quote: z
    .string()
    .trim()
    .min(1)
    .max(500, "Source quote is too long (max 500 characters)."),
});

export const parsedSyllabusSchema = z.object({
  course_code: z
    .string()
    .trim()
    .regex(/^[A-Z]{2,6}\*\d{4}$/, "Course code looks like CIS*1250."),
  course_title: z
    .string()
    .trim()
    .min(1)
    .max(200, "Course title is too long (max 200 characters)."),
  term: z.string().regex(/^[FWS]\d{2}$/, "Term looks like F25."),
  assessments: z.array(parsedAssessmentSchema).min(1),
  grading_notes: z.string().trim().max(500).nullable(),
  /** Which parser release produced this. Stored on syllabi.model. */
  model: z.string().trim().min(1).max(64),
});

export type ParsedAssessment = z.infer<typeof parsedAssessmentSchema>;
export type ParsedSyllabus = z.infer<typeof parsedSyllabusSchema>;
