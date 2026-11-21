"use server";

import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { recordParse, releaseParse, reserveParse } from "@/lib/ai/limits";
import { runLocalBaseline } from "@/lib/parser/run-local";
import { findSharedSyllabus } from "@/lib/shared-syllabi";
import { createClient, getUser } from "@/lib/supabase/server";
import {
  parsedSyllabusSchema,
  type ParsedSyllabus,
} from "@/lib/validation/parser";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ProcessState = {
  ok?: boolean;
  error?: string;
  source?: "shared" | "parser";
};

type CourseRow = {
  course_code: string;
  title: string | null;
  term: string;
};

type Loaded = {
  userId: string;
  supabase: SupabaseClient<Database>;
  syllabusId: string;
  courseId: string;
  filePath: string;
  course: CourseRow;
  school: string;
};

async function loadOwnedPending(
  syllabusId: string,
): Promise<{ ok: true; data: Loaded } | { ok: false; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Sign in again." };

  const supabase = await createClient();
  const { data: syllabus, error } = await supabase
    .from("syllabi")
    .select(
      "id, user_id, file_path, parse_status, course_id, courses(course_code, title, term)",
    )
    .eq("id", syllabusId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !syllabus) return { ok: false, error: "That outline wasn't found." };
  if (syllabus.parse_status !== "pending" && syllabus.parse_status !== "failed") {
    return { ok: false, error: "That outline was already processed." };
  }

  const course = Array.isArray(syllabus.courses)
    ? syllabus.courses[0]
    : syllabus.courses;
  if (!course || !syllabus.course_id) {
    return { ok: false, error: "That outline has no course." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("school")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.school) {
    return { ok: false, error: "Pick your school and term first." };
  }

  return {
    ok: true,
    data: {
      userId: user.id,
      supabase,
      syllabusId: syllabus.id,
      courseId: syllabus.course_id,
      filePath: syllabus.file_path,
      course,
      school: profile.school,
    },
  };
}

async function saveParsed(
  data: Loaded,
  parsed: ParsedSyllabus,
  source: "shared" | "parser",
): Promise<ProcessState> {
  const { error } = await data.supabase
    .from("syllabi")
    .update({
      parse_status: "parsed",
      raw_ai_json: parsed,
      model: parsed.model,
      error_message: null,
    })
    .eq("id", data.syllabusId)
    .eq("user_id", data.userId);

  if (error) return { error: "Couldn't save the result. Try again." };

  if (parsed.course_title) {
    await data.supabase
      .from("courses")
      .update({ title: parsed.course_title })
      .eq("id", data.courseId)
      .eq("user_id", data.userId)
      .is("title", null);
  }

  return { ok: true, source };
}

/** Copy classmate-confirmed assessments onto this syllabus. No parse cost. */
export async function importSharedSyllabus(
  syllabusId: string,
): Promise<ProcessState> {
  const loaded = await loadOwnedPending(syllabusId);
  if (!loaded.ok) return { error: loaded.error };

  const { data } = loaded;
  const shared = await findSharedSyllabus(data.supabase, {
    school: data.school,
    courseCode: data.course.course_code,
    term: data.course.term,
  });
  if (!shared) {
    return { error: "No classmate-confirmed outline for that course yet." };
  }

  const built = parsedSyllabusSchema.safeParse({
    course_code: data.course.course_code,
    course_title: data.course.title ?? data.course.course_code,
    term: data.course.term,
    assessments: shared.assessments,
    grading_notes: null,
    model: "shared",
  });
  if (!built.success) {
    return {
      error: "The shared outline looks broken. Try reading the PDF instead.",
    };
  }

  return saveParsed(data, built.data, "shared");
}

/** Download the PDF and run the local rules parser. Costs one daily parse. */
export async function parseUploadedSyllabus(
  syllabusId: string,
): Promise<ProcessState> {
  const loaded = await loadOwnedPending(syllabusId);
  if (!loaded.ok) return { error: loaded.error };

  const { data } = loaded;

  // Headline path: never parse when classmates already confirmed this course.
  const shared = await findSharedSyllabus(data.supabase, {
    school: data.school,
    courseCode: data.course.course_code,
    term: data.course.term,
  });
  if (shared) {
    return {
      error:
        "Classmates already confirmed this course. Import their deadlines instead.",
    };
  }

  const reserved = await reserveParse(data.userId);
  if (!reserved.allowed) {
    return { error: reserved.message };
  }

  const tempRoot = await mkdtemp(path.join(tmpdir(), "termly-parse-"));
  const pdfPath = path.join(tempRoot, "outline.pdf");

  try {
    const downloaded = await data.supabase.storage
      .from("syllabi")
      .download(data.filePath);

    if (downloaded.error || !downloaded.data) {
      await releaseParse(data.userId);
      return { error: "Couldn't download the PDF. Try uploading again." };
    }

    const bytes = Buffer.from(await downloaded.data.arrayBuffer());
    await writeFile(pdfPath, bytes);

    let parsed: ParsedSyllabus;
    try {
      parsed = await runLocalBaseline(pdfPath);
    } catch (error) {
      await releaseParse(data.userId);
      const message =
        error instanceof Error ? error.message : "The parser failed.";
      await data.supabase
        .from("syllabi")
        .update({
          parse_status: "failed",
          error_message: message.slice(0, 500),
        })
        .eq("id", data.syllabusId)
        .eq("user_id", data.userId);
      return { error: message };
    }

    // Trust the course the student named; the PDF may omit or misread the code.
    parsed = {
      ...parsed,
      course_code: data.course.course_code,
      term: data.course.term,
      course_title:
        parsed.course_title || data.course.title || data.course.course_code,
    };

    const checked = parsedSyllabusSchema.safeParse(parsed);
    if (!checked.success) {
      await releaseParse(data.userId);
      const message =
        checked.error.issues[0]?.message ??
        "The parser output failed validation.";
      await data.supabase
        .from("syllabi")
        .update({
          parse_status: "failed",
          error_message: message.slice(0, 500),
        })
        .eq("id", data.syllabusId)
        .eq("user_id", data.userId);
      return { error: message };
    }

    const saved = await saveParsed(data, checked.data, "parser");
    if (!saved.ok) {
      await releaseParse(data.userId);
      return saved;
    }

    await recordParse({
      userId: data.userId,
      feature: "syllabus_parse",
      model: checked.data.model,
    });

    return saved;
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}
