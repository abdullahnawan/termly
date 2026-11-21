import Link from "next/link";
import { redirect } from "next/navigation";

import { SyllabusReviewForm } from "@/components/SyllabusReviewForm";
import { onboardingDone, termLabel } from "@/lib/profile";
import { assessmentsFromParsed } from "@/lib/review";
import { createClient, getUser } from "@/lib/supabase/server";
import { parsedSyllabusSchema } from "@/lib/validation/parser";

export const metadata = { title: "Review deadlines — Termly" };

export const instant = false;

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function SyllabusReviewPage({ params }: PageProps) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=/syllabus/${id}/review`);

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
    .select("id, parse_status, raw_ai_json, courses(course_code, title, term)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!syllabus) redirect("/dashboard");

  if (syllabus.parse_status === "pending" || syllabus.parse_status === "failed") {
    redirect(`/syllabus/${id}`);
  }

  if (syllabus.parse_status === "confirmed") {
    redirect("/dashboard");
  }

  const course = Array.isArray(syllabus.courses)
    ? syllabus.courses[0]
    : syllabus.courses;
  if (!course) redirect("/dashboard");

  const parsed = parsedSyllabusSchema.safeParse(syllabus.raw_ai_json);
  if (!parsed.success) {
    redirect(`/syllabus/${id}`);
  }

  const assessments = assessmentsFromParsed(parsed.data);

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
          Check these deadlines
        </h1>
        <p className="mt-2.5 max-w-[46ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          {course.title ?? parsed.data.course_title}. Low-confidence fields are
          highlighted. Vague dates stay blank — don&apos;t invent one.
        </p>

        <SyllabusReviewForm
          syllabusId={syllabus.id}
          courseCode={course.course_code}
          initialAssessments={assessments}
          initialNotes={parsed.data.grading_notes}
        />
      </main>
    </div>
  );
}
