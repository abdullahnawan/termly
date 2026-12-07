"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  deleteCourseGoogleEvents,
  syncCourseToGoogle,
} from "@/lib/google/calendar";
import { createClient, getUser } from "@/lib/supabase/server";
import { courseCodeSchema } from "@/lib/validation/upload";

export type CourseActionState = {
  ok?: boolean;
  error?: string;
};

const updateCourseSchema = z.object({
  courseId: z.string().uuid(),
  courseCode: courseCodeSchema,
  title: z
    .string()
    .trim()
    .max(200, "Keep the title under 200 characters.")
    .transform((value) => (value ? value : null)),
});

/** Rename a course and push the new titles into the Termly Google calendar. */
export async function updateCourse(input: unknown): Promise<CourseActionState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  const parsed = updateCourseSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the course details." };
  }

  const { courseId, courseCode, title } = parsed.data;
  const supabase = await createClient();

  const { data: course, error: loadError } = await supabase
    .from("courses")
    .select("id, course_code, title, term")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (loadError || !course) {
    return { error: "Couldn't find that course." };
  }

  if (courseCode !== course.course_code) {
    const clash = await supabase
      .from("courses")
      .select("id")
      .eq("user_id", user.id)
      .eq("course_code", courseCode)
      .eq("term", course.term)
      .neq("id", courseId)
      .maybeSingle();

    if (clash.error) {
      return { error: "Couldn't save that. Try again." };
    }
    if (clash.data) {
      return { error: `You already have ${courseCode} this term.` };
    }
  }

  const { error: updateError } = await supabase
    .from("courses")
    .update({ course_code: courseCode, title })
    .eq("id", courseId)
    .eq("user_id", user.id);

  if (updateError) {
    return { error: "Couldn't save that. Try again." };
  }

  if (courseCode !== course.course_code) {
    try {
      await syncCourseToGoogle({
        userId: user.id,
        courseId,
        courseCode,
      });
    } catch (calendarError) {
      console.error("google calendar sync after course edit failed", calendarError);
    }
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

/** Drop Google events, PDFs, then the course (assessments cascade). */
export async function deleteCourse(courseId: string): Promise<CourseActionState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  if (!z.string().uuid().safeParse(courseId).success) {
    return { error: "Couldn't find that course." };
  }

  const supabase = await createClient();
  const { data: course, error: loadError } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (loadError || !course) {
    return { error: "Couldn't find that course." };
  }

  const { data: outlines } = await supabase
    .from("syllabi")
    .select("file_path")
    .eq("course_id", courseId)
    .eq("user_id", user.id);

  try {
    await deleteCourseGoogleEvents({ userId: user.id, courseId });
  } catch (calendarError) {
    console.error("google calendar delete before course delete failed", calendarError);
  }

  const paths = (outlines ?? [])
    .map((row) => row.file_path)
    .filter((path): path is string => Boolean(path));
  if (paths.length > 0) {
    const removed = await supabase.storage.from("syllabi").remove(paths);
    if (removed.error) {
      console.error("syllabi storage cleanup failed", removed.error.message);
    }
  }

  const { error: deleteError } = await supabase
    .from("courses")
    .delete()
    .eq("id", courseId)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: "Couldn't delete that course. Try again." };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}
