import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { parsedAssessmentSchema } from "@/lib/validation/parser";
import type { Database } from "@/types/database";

/** What we store in shared_syllabi.assessments_json (and accept back on import). */
export const sharedAssessmentsSchema = z.array(parsedAssessmentSchema).min(1);

export type SharedAssessments = z.infer<typeof sharedAssessmentsSchema>;

export type SharedMatch = {
  id: string;
  courseCode: string;
  term: string;
  confirmedByCount: number;
  assessments: SharedAssessments;
};

type Supabase = SupabaseClient<Database>;

/**
 * Classmate-confirmed outline for this school + course + term, or null.
 * Readable by any signed-in user (RLS). Never writes here.
 */
export async function findSharedSyllabus(
  supabase: Supabase,
  args: { school: string; courseCode: string; term: string },
): Promise<SharedMatch | null> {
  const { data, error } = await supabase
    .from("shared_syllabi")
    .select("id, course_code, term, assessments_json, confirmed_by_count")
    .eq("school", args.school)
    .eq("course_code", args.courseCode)
    .eq("term", args.term)
    .maybeSingle();

  if (error || !data) return null;

  const assessments = sharedAssessmentsSchema.safeParse(data.assessments_json);
  if (!assessments.success) return null;

  return {
    id: data.id,
    courseCode: data.course_code,
    term: data.term,
    confirmedByCount: data.confirmed_by_count,
    assessments: assessments.data,
  };
}
