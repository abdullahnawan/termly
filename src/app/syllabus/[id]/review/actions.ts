"use server";

import { diffAssessmentCorrections } from "@/lib/corrections";
import { dueFields, reviewInputSchema } from "@/lib/review";
import { upsertSharedOnConfirm } from "@/lib/shared-syllabi-write";
import { createClient, getUser } from "@/lib/supabase/server";
import {
  parsedSyllabusSchema,
  type ParsedSyllabus,
} from "@/lib/validation/parser";
import type { Json } from "@/types/database";

export type ConfirmState = {
  ok?: boolean;
  error?: string;
};

/**
 * Writes the edited assessment list as confirmed rows, marks the course
 * in progress, and marks the syllabus confirmed. Shared upsert is separate.
 */
export async function confirmSyllabusReview(
  syllabusId: string,
  input: unknown,
): Promise<ConfirmState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  const edited = reviewInputSchema.safeParse(input);
  if (!edited.success) {
    return {
      error: edited.error.issues[0]?.message ?? "Check the assessment rows.",
    };
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("school")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.school) return { error: "Pick your school and term first." };

  const { data: syllabus, error } = await supabase
    .from("syllabi")
    .select("id, parse_status, raw_ai_json, course_id, courses(course_code, term, title)")
    .eq("id", syllabusId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !syllabus) return { error: "That outline wasn't found." };
  if (syllabus.parse_status !== "parsed" && syllabus.parse_status !== "confirmed") {
    return { error: "Read the outline before confirming." };
  }
  if (!syllabus.course_id) return { error: "That outline has no course." };

  const course = Array.isArray(syllabus.courses)
    ? syllabus.courses[0]
    : syllabus.courses;
  if (!course) return { error: "That outline has no course." };

  const original = parsedSyllabusSchema.safeParse(syllabus.raw_ai_json);
  if (!original.success) {
    return { error: "The stored parse looks broken. Re-read the PDF." };
  }

  const nextJson: ParsedSyllabus = {
    ...original.data,
    course_code: course.course_code,
    term: course.term,
    course_title: course.title ?? original.data.course_title,
    assessments: edited.data.assessments,
    grading_notes: edited.data.grading_notes,
  };

  const corrections = diffAssessmentCorrections(
    original.data.assessments,
    edited.data.assessments,
  );
  if (corrections.length > 0) {
    const labelRows = corrections.map((correction) => ({
      user_id: user.id,
      syllabus_id: syllabusId,
      model: original.data.model,
      before_json: (correction.before ?? null) as unknown as Json,
      after_json: (correction.after ?? null) as unknown as Json,
    }));
    const labelled = await supabase.from("parse_corrections").insert(labelRows);
    if (labelled.error) {
      console.error("parse_corrections insert failed", labelled.error.message);
    }
  }

  // Replace any previous rows for this course. Confirm is the source of truth.
  const deleted = await supabase
    .from("assessments")
    .delete()
    .eq("course_id", syllabus.course_id)
    .eq("user_id", user.id);
  if (deleted.error) return { error: "Couldn't update the assessments." };

  const rows = edited.data.assessments.map((row) => {
    const due = dueFields(row);
    return {
      course_id: syllabus.course_id!,
      // Trigger overwrites this from the course; the generated types still require it.
      user_id: user.id,
      name: row.name,
      type: row.type,
      due_at: due.due_at,
      has_due_time: due.has_due_time,
      weight_pct: row.weight_pct,
      confidence: row.confidence,
      source_quote: row.source_quote,
      confirmed: true,
    };
  });

  const inserted = await supabase.from("assessments").insert(rows);
  if (inserted.error) {
    return { error: inserted.error.message || "Couldn't save the assessments." };
  }

  const courseUpdate = await supabase
    .from("courses")
    .update({ status: "in_progress" })
    .eq("id", syllabus.course_id)
    .eq("user_id", user.id);
  if (courseUpdate.error) {
    return { error: "Assessments saved, but the course status didn't update." };
  }

  const syllabusUpdate = await supabase
    .from("syllabi")
    .update({
      parse_status: "confirmed",
      raw_ai_json: nextJson as unknown as Json,
      error_message: null,
    })
    .eq("id", syllabusId)
    .eq("user_id", user.id);

  if (syllabusUpdate.error) {
    return { error: "Assessments saved, but the syllabus status didn't update." };
  }

  try {
    await upsertSharedOnConfirm({
      school: profile.school,
      courseCode: course.course_code,
      term: course.term,
      assessments: edited.data.assessments,
    });
  } catch (shareError) {
    // Confirm already stuck for this student; sharing is best-effort for classmates.
    console.error("shared_syllabi upsert failed", shareError);
  }

  return { ok: true };
}
