import { z } from "zod";

import { normalizeCourseCode } from "@/lib/course-code";

/** Matches the syllabi bucket limit in supabase/migrations/0005_storage.sql. */
export const MAX_SYLLABUS_BYTES = 20 * 1024 * 1024;

export const courseCodeSchema = z
  .string()
  .trim()
  .min(1, "Enter a course code.")
  .refine((value) => normalizeCourseCode(value) !== null, {
    message: "Use a code like CIS*1250.",
  })
  .transform((value) => normalizeCourseCode(value)!);

export const uploadMetaSchema = z.object({
  courseCode: courseCodeSchema,
  title: z
    .string()
    .trim()
    .max(200, "Keep the title under 200 characters.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  filePath: z
    .string()
    .min(1)
    .regex(
      /^[0-9a-f-]{36}\/[A-Z0-9-]+\/[0-9a-f-]{36}\.pdf$/i,
      "That file path looks wrong.",
    ),
});

export type UploadMeta = z.infer<typeof uploadMetaSchema>;

export function assertPdfFile(file: File): string | null {
  if (file.type && file.type !== "application/pdf") {
    return "PDF only.";
  }
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return "PDF only.";
  }
  if (file.size <= 0) {
    return "That file is empty.";
  }
  if (file.size > MAX_SYLLABUS_BYTES) {
    return "Keep the PDF under 20 MB.";
  }
  return null;
}
