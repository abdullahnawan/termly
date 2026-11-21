"use server";

import {
  currentAcademicTerm,
  onboardingDone,
} from "@/lib/profile";
import { createClient, getUser } from "@/lib/supabase/server";
import { uploadMetaSchema } from "@/lib/validation/upload";

export type RegisterUploadState = {
  ok?: boolean;
  error?: string;
  syllabusId?: string;
  courseId?: string;
  courseCode?: string;
};

/**
 * Called after the browser has already put the PDF in the syllabi bucket.
 * Creates (or reuses) the course for this term, then a pending syllabi row.
 * Parsing is a later step.
 */
export async function registerSyllabusUpload(
  input: unknown,
): Promise<RegisterUploadState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  const parsed = uploadMetaSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the course code." };
  }

  const { courseCode, title, filePath } = parsed.data;

  // The first folder must be their own uid — same rule as the storage policies.
  if (!filePath.startsWith(`${user.id}/`)) {
    return { error: "That file path looks wrong." };
  }

  const supabase = await createClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("school, term_sequence")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { error: "Couldn't save that. Try again." };
  }

  if (!onboardingDone(profile.school, profile.term_sequence)) {
    return { error: "Pick your school and term first." };
  }

  const term = currentAcademicTerm(profile.term_sequence);
  if (!term) {
    return { error: "Pick your school and term first." };
  }

  const existing = await supabase
    .from("courses")
    .select("id")
    .eq("user_id", user.id)
    .eq("course_code", courseCode)
    .eq("term", term)
    .maybeSingle();

  if (existing.error) {
    return { error: "Couldn't save that. Try again." };
  }

  let courseId = existing.data?.id;

  if (!courseId) {
    const inserted = await supabase
      .from("courses")
      .insert({
        user_id: user.id,
        course_code: courseCode,
        term,
        title: title ?? null,
        status: "planned",
      })
      .select("id")
      .single();

    if (inserted.error || !inserted.data) {
      return { error: "Couldn't save that. Try again." };
    }
    courseId = inserted.data.id;
  } else if (title) {
    await supabase
      .from("courses")
      .update({ title })
      .eq("id", courseId)
      .eq("user_id", user.id);
  }

  const syllabus = await supabase
    .from("syllabi")
    .insert({
      user_id: user.id,
      course_id: courseId,
      file_path: filePath,
      parse_status: "pending",
    })
    .select("id")
    .single();

  if (syllabus.error || !syllabus.data) {
    return { error: "The PDF uploaded, but saving the record failed. Try again." };
  }

  return {
    ok: true,
    syllabusId: syllabus.data.id,
    courseId,
    courseCode,
  };
}
