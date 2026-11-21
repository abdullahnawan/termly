import Link from "next/link";
import { redirect } from "next/navigation";

import { SyllabusProcessForm } from "@/components/SyllabusProcessForm";
import { onboardingDone, termLabel } from "@/lib/profile";
import { findSharedSyllabus } from "@/lib/shared-syllabi";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata = { title: "Process outline — Termly" };

export const instant = false;

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function SyllabusProcessPage({ params }: PageProps) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=/syllabus/${id}`);

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("school, term_sequence")
    .eq("id", user.id)
    .maybeSingle();

  if (!onboardingDone(profile?.school, profile?.term_sequence)) {
    redirect("/onboarding");
  }

  const { data: syllabus } = await supabase
    .from("syllabi")
    .select(
      "id, parse_status, error_message, courses(course_code, title, term)",
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!syllabus) redirect("/dashboard");

  const course = Array.isArray(syllabus.courses)
    ? syllabus.courses[0]
    : syllabus.courses;

  if (!course) redirect("/dashboard");

  if (syllabus.parse_status === "parsed") {
    redirect(`/syllabus/${id}/review`);
  }
  if (syllabus.parse_status === "confirmed") {
    redirect("/dashboard");
  }

  const shared =
    profile?.school &&
    (await findSharedSyllabus(supabase, {
      school: profile.school,
      courseCode: course.course_code,
      term: course.term,
    }));

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-soft">
        <div className="mx-auto flex max-w-[64rem] items-baseline justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/dashboard"
            className="font-display text-[1.125rem] font-semibold tracking-tight text-ink"
          >
            Termly
          </Link>
          <Link
            href="/dashboard"
            className="text-[0.875rem] text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            Back
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[64rem] flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <p className="font-mono text-[0.875rem] text-ink-soft">
          {course.course_code} · {termLabel(course.term)}
        </p>
        <h1 className="mt-2 font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          {shared
            ? "Import classmate deadlines"
            : syllabus.parse_status === "failed"
              ? "Couldn't read that outline"
              : "Read this outline"}
        </h1>
        {course.title && (
          <p className="mt-2 text-[0.9375rem] text-ink-soft">{course.title}</p>
        )}

        {syllabus.parse_status === "failed" && syllabus.error_message && (
          <p role="alert" className="mt-4 max-w-[46ch] text-[0.875rem] text-load">
            {syllabus.error_message}
          </p>
        )}

        {syllabus.parse_status === "pending" || syllabus.parse_status === "failed" ? (
          <SyllabusProcessForm
            syllabusId={syllabus.id}
            courseCode={course.course_code}
            sharedCount={shared ? shared.assessments.length : null}
          />
        ) : null}

        {syllabus.parse_status === "failed" && !shared && (
          <p className="mt-4 max-w-[46ch] text-[0.8125rem] text-ink-faint">
            You can try reading it again. A second attempt uses another daily
            parse.
          </p>
        )}
      </main>
    </div>
  );
}
