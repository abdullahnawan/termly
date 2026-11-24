"use server";

import { diffAssessmentCorrections } from "@/lib/corrections";
import { syncCourseToGoogle } from "@/lib/google/calendar";
import { one } from "@/lib/one";
import {
  confidenceFromParse,
  dueFields,
  reviewInputSchema,
} from "@/lib/review";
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
  /** False when deadlines saved but classmates did not get the shared copy. */
  sharedOk?: boolean;
};

/**
 * Writes the edited assessment list as confirmed rows, marks the course
 * in progress, and marks the syllabus confirmed.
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
  // Re-confirm would rewrite live rows and shared counts; edit means re-parse.
  if (syllabus.parse_status !== "parsed") {
    return { error: "Read the outline before confirming." };
  }
  if (!syllabus.course_id) return { error: "That outline has no course." };

  const course = one(syllabus.courses);
  if (!course) return { error: "That outline has no course." };

  const original = parsedSyllabusSchema.safeParse(syllabus.raw_ai_json);
  if (!original.success) {
    return { error: "The stored parse looks broken. Re-read the PDF." };
  }

  const assessments = edited.data.assessments.map((row) => ({
    ...row,
    confidence: confidenceFromParse(original.data.assessments, row),
  }));

  const nextJson: ParsedSyllabus = {
    ...original.data,
    course_code: course.course_code,
    term: course.term,
    course_title: course.title ?? original.data.course_title,
    assessments,
    grading_notes: edited.data.grading_notes,
  };

  const { data: previous, error: previousError } = await supabase
    .from("assessments")
    .select("id")
    .eq("course_id", syllabus.course_id)
    .eq("user_id", user.id);
  if (previousError) return { error: "Couldn't update the assessments." };

  const rows = assessments.map((row) => {
    const due = dueFields(row);
    return {
      course_id: syllabus.course_id!,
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

  // Insert first so a failure leaves the old rows in place.
  const inserted = await supabase.from("assessments").insert(rows);
  if (inserted.error) {
    return { error: inserted.error.message || "Couldn't save the assessments." };
  }

  const oldIds = (previous ?? []).map((row) => row.id);
  if (oldIds.length > 0) {
    const deleted = await supabase
      .from("assessments")
      .delete()
      .in("id", oldIds)
      .eq("user_id", user.id);
    if (deleted.error) {
      return {
        error:
          "New deadlines saved, but old ones could not be cleared. Refresh and check the list.",
      };
    }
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

  const corrections = diffAssessmentCorrections(
    original.data.assessments,
    assessments,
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

  let sharedOk = true;
  try {
    await upsertSharedOnConfirm({
      school: profile.school,
      courseCode: course.course_code,
      term: course.term,
      assessments,
    });
  } catch (shareError) {
    sharedOk = false;
    console.error("shared_syllabi upsert failed", shareError);
  }

  // Best-effort. Missing Google tokens or unverified OAuth still leave .ics.
  try {
    await syncCourseToGoogle({
      userId: user.id,
      courseId: syllabus.course_id,
      courseCode: course.course_code,
    });
  } catch (calendarError) {
    console.error("google calendar sync failed", calendarError);
  }

  return { ok: true, sharedOk };
}
